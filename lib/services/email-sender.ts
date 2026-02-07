/**
 * Email Sender Service
 *
 * Sends emails via SMTP (Gmail or any SMTP provider) with:
 * - Domain rotation
 * - Warmup limit enforcement
 * - Signature-based domain matching
 */

import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { db, sendingDomains, emailSequences, leads, inboxMessages } from "@/lib/db";
import { eq, and, sql } from "drizzle-orm";

// Lazy initialization of SMTP transporter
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

/** Get the SMTP sender identity from env vars */
function getSmtpSender(): { fromName: string; fromEmail: string } {
  return {
    fromName: process.env.SMTP_FROM_NAME || process.env.SMTP_USER || "",
    fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "",
  };
}

// Cadence configuration (days between emails)
export const EMAIL_CADENCE = {
  1: 0,  // Email 1 sent immediately when sequence starts
  2: 3,  // 3 days after Email 1
  3: 4,  // 4 days after Email 2 (7 days total)
  4: 5,  // 5 days after Email 3 (12 days total)
  5: 7,  // 7 days after Email 4 (19 days total)
};

// Warmup schedule (days since warmup start -> daily limit)
export const WARMUP_SCHEDULE = [
  { days: 0, limit: 10 },   // Week 1: 10/day
  { days: 7, limit: 25 },   // Week 2: 25/day
  { days: 14, limit: 50 },  // Week 3: 50/day
  { days: 21, limit: 75 },  // Week 4: 75/day
  { days: 28, limit: 100 }, // Week 5+: 100/day (max)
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

/**
 * Calculate daily limit based on warmup progress
 */
function calculateDailyLimit(warmupStartDate: Date): number {
  const daysSinceWarmup = Math.floor(
    (Date.now() - warmupStartDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  // Find the applicable limit from warmup schedule
  let limit = WARMUP_SCHEDULE[0].limit;
  for (const tier of WARMUP_SCHEDULE) {
    if (daysSinceWarmup >= tier.days) {
      limit = tier.limit;
    }
  }

  return limit;
}

/**
 * Get today's date string for tracking daily sends
 */
function getTodayString(): string {
  return new Date().toISOString().split("T")[0];
}

/**
 * Reset daily counters if it's a new day
 */
async function resetDailyCountersIfNeeded(): Promise<void> {
  const today = getTodayString();

  await db
    .update(sendingDomains)
    .set({ sentToday: 0, lastResetDate: today })
    .where(
      sql`${sendingDomains.lastResetDate} IS NULL OR ${sendingDomains.lastResetDate} != ${today}`
    );
}

/**
 * Select the best domain for sending
 *
 * Priority:
 * 1. Domain matching signature name (if provided)
 * 2. Preferred domain (if specified and available)
 * 3. Domain with most remaining capacity
 */
export async function selectDomain(
  signatureName?: string,
  preferredDomainId?: string
): Promise<{ domain: typeof sendingDomains.$inferSelect; remainingCapacity: number } | null> {
  await resetDailyCountersIfNeeded();

  // Get all active domains
  const domains = await db
    .select()
    .from(sendingDomains)
    .where(eq(sendingDomains.isActive, true));

  if (domains.length === 0) {
    return null;
  }

  // Calculate capacity for each domain
  const domainsWithCapacity = domains.map((domain) => {
    const dailyLimit = calculateDailyLimit(domain.warmupStartDate || new Date());
    const remainingCapacity = dailyLimit - (domain.sentToday || 0);

    return {
      domain,
      dailyLimit,
      remainingCapacity,
      // Check if signature matches
      matchesSignature: signatureName
        ? domain.fromName?.toLowerCase().includes(signatureName.toLowerCase()) ||
          domain.fromEmail?.toLowerCase().includes(signatureName.toLowerCase())
        : false,
    };
  });

  // Filter to domains with capacity
  const availableDomains = domainsWithCapacity.filter((d) => d.remainingCapacity > 0);

  if (availableDomains.length === 0) {
    return null;
  }

  // Priority 1: Match signature
  if (signatureName) {
    const signatureMatch = availableDomains.find((d) => d.matchesSignature);
    if (signatureMatch) {
      return {
        domain: signatureMatch.domain,
        remainingCapacity: signatureMatch.remainingCapacity,
      };
    }
  }

  // Priority 2: Preferred domain
  if (preferredDomainId) {
    const preferred = availableDomains.find((d) => d.domain.id === preferredDomainId);
    if (preferred) {
      return {
        domain: preferred.domain,
        remainingCapacity: preferred.remainingCapacity,
      };
    }
  }

  // Priority 3: Domain with most capacity (round-robin effect)
  const sorted = availableDomains.sort((a, b) => b.remainingCapacity - a.remainingCapacity);
  return {
    domain: sorted[0].domain,
    remainingCapacity: sorted[0].remainingCapacity,
  };
}

/**
 * Extract signature name from email body
 * Looks for patterns like "— Name", "Best, Name", "Regards, Name"
 */
function extractSignatureName(body: string): string | undefined {
  // Common sign-off patterns
  const patterns = [
    /(?:—|--|Best|Regards|Cheers|Thanks|Warm regards|Kind regards|Best regards),?\s*\n?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i,
    /\n([A-Z][a-z]+)\s*$/i, // Just a name at the end
  ];

  for (const pattern of patterns) {
    const match = body.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return undefined;
}

/**
 * Send a single email via SMTP
 */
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
    // Auto-detect signature name if not provided
    const detectedSignature = signatureName || extractSignatureName(body);

    // Select domain for warmup/capacity tracking only
    const domainResult = await selectDomain(detectedSignature, preferredDomain);

    // Always use SMTP env vars for sender identity
    const sender = getSmtpSender();

    const fromAddress = `${sender.fromName} <${sender.fromEmail}>`;
    const htmlContent = htmlBody || body.replace(/\n/g, "<br>");

    // Send via SMTP
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text: body,
      html: htmlContent,
      replyTo: replyTo || sender.fromEmail,
    });

    // Update domain sent count if we have a domain record
    if (domainResult) {
      await db
        .update(sendingDomains)
        .set({
          sentToday: (domainResult.domain.sentToday || 0) + 1,
          updatedAt: new Date(),
        })
        .where(eq(sendingDomains.id, domainResult.domain.id));
    }

    // Record outbound message in inbox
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

    // Update sequence with sent timestamp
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

/**
 * Send a reply email via SMTP (used by inbox reply route)
 *
 * Supports optional ICS calendar invite attachment for meeting scheduling.
 */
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

  // Build mail options
  const mailOptions: Record<string, unknown> = {
    from: options.from,
    to: options.to,
    subject: options.subject,
    text: options.text,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
  };

  // Add ICS attachment if provided
  if (options.icsAttachment) {
    mailOptions.attachments = [
      {
        filename: options.icsAttachment.filename,
        content: options.icsAttachment.content,
        contentType: options.icsAttachment.contentType,
      },
    ];
  }

  // Add ICS as alternative content type for inline calendar rendering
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

/**
 * Schedule the next email in a sequence
 */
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
    // Sequence complete
    await db
      .update(emailSequences)
      .set({
        status: "completed",
        updatedAt: new Date(),
      })
      .where(eq(emailSequences.id, sequenceId));

    return null;
  }

  // Calculate next send date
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

/**
 * Get domain stats for dashboard
 */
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
