import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { db, sendingDomains, emailSequences, leads, inboxMessages } from "@/lib/db";
import { eq, and, sql } from "drizzle-orm";

let smtpTransporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!smtpTransporter) {
    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (!host || !user || !pass) {
      throw new Error(
        "SMTP is not configured. Please add SMTP_HOST, SMTP_USER, and SMTP_PASS to your .env.local file."
      );
    }

    smtpTransporter = nodemailer.createTransport({
      host,
      port: parseInt(port || "587", 10),
      secure: port === "465",
      auth: { user, pass },
    });
  }
  return smtpTransporter;
}

function getSmtpSender(): { fromName: string; fromEmail: string } {
  return {
    fromName: process.env.SMTP_FROM_NAME || process.env.SMTP_USER || "",
    fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "",
  };
}

export const EMAIL_CADENCE = {
  1: 0,
  2: 3,
  3: 4,
  4: 5,
  5: 7,
};

export const WARMUP_SCHEDULE = [
  { days: 0, limit: 10 },
  { days: 7, limit: 25 },
  { days: 14, limit: 50 },
  { days: 21, limit: 75 },
  { days: 28, limit: 100 },
];

export interface SendEmailOptions {
  to: string;
  subject: string;
  body: string;
  htmlBody?: string;
  replyTo?: string;
  leadId: string;
  sequenceId: string;
  emailNumber: number;
  preferredDomain?: string;
  signatureName?: string;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
  domain?: string;
}

function calculateDailyLimit(warmupStartDate: Date): number {
  const daysSinceWarmup = Math.floor(
    (Date.now() - warmupStartDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  let limit = WARMUP_SCHEDULE[0].limit;
  for (const tier of WARMUP_SCHEDULE) {
    if (daysSinceWarmup >= tier.days) {
      limit = tier.limit;
    }
  }

  return limit;
}

function getTodayString(): string {
  return new Date().toISOString().split("T")[0];
}

async function resetDailyCountersIfNeeded(): Promise<boolean> {
  const today = getTodayString();

  const result = await db
    .update(sendingDomains)
    .set({ sentToday: 0, lastResetDate: today })
    .where(
      sql`${sendingDomains.lastResetDate} IS NULL OR ${sendingDomains.lastResetDate} != ${today}`
    );

  // Returns true when at least one row was reset (rowCount available on Neon/pg drivers)
  return (result as any).rowCount > 0;
}

// In-memory cache for active sending domains to avoid a DB round-trip on every send
let domainCache: { domains: (typeof sendingDomains.$inferSelect)[]; fetchedAt: number } | null = null;
const DOMAIN_CACHE_TTL = 30_000; // 30 seconds

export async function selectDomain(
  signatureName?: string,
  preferredDomainId?: string
): Promise<{ domain: typeof sendingDomains.$inferSelect; remainingCapacity: number } | null> {
  const didReset = await resetDailyCountersIfNeeded();

  // Invalidate cache when daily counters were actually reset so we get fresh sentToday values
  if (didReset) {
    domainCache = null;
  }

  let domains: (typeof sendingDomains.$inferSelect)[];
  if (domainCache && Date.now() - domainCache.fetchedAt < DOMAIN_CACHE_TTL) {
    domains = domainCache.domains;
  } else {
    domains = await db
      .select()
      .from(sendingDomains)
      .where(eq(sendingDomains.isActive, true));
    domainCache = { domains, fetchedAt: Date.now() };
  }

  if (domains.length === 0) {
    return null;
  }

  const domainsWithCapacity = domains.map((domain) => {
    const dailyLimit = calculateDailyLimit(domain.warmupStartDate || new Date());
    const remainingCapacity = dailyLimit - (domain.sentToday || 0);

    return {
      domain,
      dailyLimit,
      remainingCapacity,
      matchesSignature: signatureName
        ? domain.fromName?.toLowerCase().includes(signatureName.toLowerCase()) ||
          domain.fromEmail?.toLowerCase().includes(signatureName.toLowerCase())
        : false,
    };
  });

  const availableDomains = domainsWithCapacity.filter((d) => d.remainingCapacity > 0);

  if (availableDomains.length === 0) {
    return null;
  }

  if (signatureName) {
    const signatureMatch = availableDomains.find((d) => d.matchesSignature);
    if (signatureMatch) {
      return {
        domain: signatureMatch.domain,
        remainingCapacity: signatureMatch.remainingCapacity,
      };
    }
  }

  if (preferredDomainId) {
    const preferred = availableDomains.find((d) => d.domain.id === preferredDomainId);
    if (preferred) {
      return {
        domain: preferred.domain,
        remainingCapacity: preferred.remainingCapacity,
      };
    }
  }

  const sorted = availableDomains.sort((a, b) => b.remainingCapacity - a.remainingCapacity);
  return {
    domain: sorted[0].domain,
    remainingCapacity: sorted[0].remainingCapacity,
  };
}

function extractSignatureName(body: string): string | undefined {
  const patterns = [
    /(?:—|--|Best|Regards|Cheers|Thanks|Warm regards|Kind regards|Best regards),?\s*\n?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
    /\n([A-Z][a-z]+)\s*$/i,
  ];

  for (const pattern of patterns) {
    const match = body.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return undefined;
}

export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const {
    to,
    subject,
    body,
    htmlBody,
    replyTo,
    leadId,
    sequenceId,
    emailNumber,
    preferredDomain,
    signatureName,
  } = options;

  try {
    const detectedSignature = signatureName || extractSignatureName(body);

    const domainResult = await selectDomain(detectedSignature, preferredDomain);

    const sender = getSmtpSender();

    const fromAddress = `${sender.fromName} <${sender.fromEmail}>`;
    const htmlContent = htmlBody || body.replace(/\n/g, "<br>");

    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text: body,
      html: htmlContent,
      replyTo: replyTo || sender.fromEmail,
    });

    if (domainResult) {
      await db
        .update(sendingDomains)
        .set({
          sentToday: (domainResult.domain.sentToday || 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(sendingDomains.id, domainResult.domain.id));
    }

    await db.insert(inboxMessages).values({
      leadId,
      sequenceId,
      direction: "outbound",
      fromEmail: sender.fromEmail,
      toEmail: to,
      subject,
      body,
      htmlBody: htmlContent,
      messageId: info.messageId,
    });

    const sentAtField = `email${emailNumber}SentAt` as keyof typeof emailSequences.$inferSelect;
    await db
      .update(emailSequences)
      .set({
        [sentAtField]: new Date(),
        currentEmail: emailNumber,
        updatedAt: new Date(),
      })
      .where(eq(emailSequences.id, sequenceId));

    console.log(
      `[Email Send] Sent email ${emailNumber} to ${to} via SMTP (${sender.fromEmail})`
    );

    return {
      success: true,
      messageId: info.messageId,
      domain: domainResult?.domain.domain || sender.fromEmail,
    };
  } catch (error) {
    console.error("[Email Send] SMTP error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export async function sendReply(options: {
  from: string;
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string;
  references?: string;
  icsAttachment?: {
    filename: string;
    content: string;
    contentType: string;
  };
  icsAlternative?: {
    contentType: string;
    content: string;
  };
}): Promise<{ messageId?: string; error?: string }> {
  const transporter = getTransporter();

  const headers: Record<string, string> = {};
  if (options.inReplyTo) {
    headers["In-Reply-To"] = options.inReplyTo;
    headers["References"] = options.references || options.inReplyTo;
  }

  const mailOptions: Record<string, unknown> = {
    from: options.from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  };

  if (options.icsAttachment) {
    mailOptions.attachments = [
      {
        filename: options.icsAttachment.filename,
        content: options.icsAttachment.content,
        contentType: options.icsAttachment.contentType,
      },
    ];
  }

  if (options.icsAlternative) {
    mailOptions.alternatives = [
      {
        contentType: options.icsAlternative.contentType,
        content: options.icsAlternative.content,
      },
    ];
  }

  const info = await transporter.sendMail(mailOptions);

  return { messageId: info.messageId };
}

export async function scheduleNextEmail(sequenceId: string): Promise<Date | null> {
  const [sequence] = await db
    .select()
    .from(emailSequences)
    .where(eq(emailSequences.id, sequenceId));

  if (!sequence) {
    return null;
  }

  const currentEmail = sequence.currentEmail || 1;
  const nextEmail = currentEmail + 1;

  if (nextEmail > 5) {
    await db
      .update(emailSequences)
      .set({
        status: "completed",
        updatedAt: new Date(),
      })
      .where(eq(emailSequences.id, sequenceId));

    return null;
  }

  const daysToWait = EMAIL_CADENCE[nextEmail as keyof typeof EMAIL_CADENCE] || 3;
  const nextSendDate = new Date();
  nextSendDate.setDate(nextSendDate.getDate() + daysToWait);

  await db
    .update(emailSequences)
    .set({
      nextSendAt: nextSendDate,
      updatedAt: new Date(),
    })
    .where(eq(emailSequences.id, sequenceId));

  return nextSendDate;
}

export async function getDomainStats(): Promise<
  Array<{
    id: string;
    domain: string;
    fromEmail: string;
    fromName: string;
    sentToday: number;
    dailyLimit: number;
    remainingCapacity: number;
    isActive: boolean;
    warmupDays: number;
  }>
> {
  await resetDailyCountersIfNeeded();

  const domains = await db.select().from(sendingDomains);

  return domains.map((domain) => {
    const warmupDays = Math.floor(
      (Date.now() - (domain.warmupStartDate?.getTime() || Date.now())) /
        (1000 * 60 * 60 * 24)
    );
    const dailyLimit = calculateDailyLimit(domain.warmupStartDate || new Date());

    return {
      id: domain.id,
      domain: domain.domain,
      fromEmail: domain.fromEmail,
      fromName: domain.fromName,
      sentToday: domain.sentToday || 0,
      dailyLimit,
      remainingCapacity: dailyLimit - (domain.sentToday || 0),
      isActive: domain.isActive ?? true,
      warmupDays,
    };
  });
}
