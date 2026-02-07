/**
 * IMAP Poller Service
 *
 * Polls Gmail IMAP inbox for new replies from leads.
 * Uses the same SMTP_USER / SMTP_PASS credentials configured for sending.
 * Feeds incoming emails into the existing processReply() pipeline.
 */

import { ImapFlow } from "imapflow";
import { db, leads, inboxMessages } from "@/lib/db";
import { eq } from "drizzle-orm";
import { processReply, type IncomingEmail } from "./reply-processor";
import { stripEmailQuotes } from "@/lib/utils/strip-email-quotes";

export interface PollResult {
  processed: number;
  skipped: number;
  errors: number;
  details: Array<{
    from: string;
    subject: string;
    status: "processed" | "skipped_no_lead" | "skipped_duplicate" | "error";
    error?: string;
  }>;
}

/**
 * Create an IMAP client using existing SMTP credentials
 */
function createImapClient(): ImapFlow {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    throw new Error(
      "SMTP_USER and SMTP_PASS are required for IMAP polling. These are the same Gmail credentials used for sending."
    );
  }

  return new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
  });
}

/**
 * Extract plain email address from "Name <email>" format
 */
function extractEmailAddress(addr: string): string {
  const match = addr.match(/<([^>]+)>/);
  return match ? match[1].toLowerCase() : addr.toLowerCase().trim();
}

/**
 * Poll Gmail IMAP for unseen messages and process replies from known leads
 */
export async function pollForReplies(): Promise<PollResult> {
  const result: PollResult = {
    processed: 0,
    skipped: 0,
    errors: 0,
    details: [],
  };

  const client = createImapClient();

  try {
    await client.connect();
    console.log("[IMAP Poller] Connected to Gmail IMAP");

    // Open INBOX
    const lock = await client.getMailboxLock("INBOX");

    try {
      // Search for unseen messages
      const unseenMessages = await client.search({ seen: false }, { uid: true });

      if (!unseenMessages || unseenMessages.length === 0) {
        console.log("[IMAP Poller] No unseen messages found");
        return result;
      }

      console.log(`[IMAP Poller] Found ${unseenMessages.length} unseen messages`);

      // Get all lead emails for quick lookup
      const allLeads = await db
        .select({ email: leads.email })
        .from(leads);
      const leadEmailSet = new Set(allLeads.map((l) => l.email.toLowerCase()));
      console.log(`[IMAP Poller] Lead emails in DB (${leadEmailSet.size}):`, [...leadEmailSet]);

      // Process each unseen message
      for (const uid of unseenMessages) {
        try {
          // Fetch full message
          const fetchResult = await client.fetchOne(uid, {
            envelope: true,
            source: true,
            bodyStructure: true,
          }, { uid: true });

          if (!fetchResult) {
            console.log(`[IMAP Poller] UID ${uid}: fetch returned empty, skipping`);
            result.skipped++;
            continue;
          }
          const message = fetchResult as import("imapflow").FetchMessageObject;
          if (!message.envelope) {
            console.log(`[IMAP Poller] UID ${uid}: no envelope, skipping`);
            result.skipped++;
            continue;
          }

          const envelope = message.envelope;
          const fromAddr = envelope.from?.[0];
          const toAddr = envelope.to?.[0];

          if (!fromAddr?.address) {
            console.log(`[IMAP Poller] UID ${uid}: no sender address, skipping`);
            result.skipped++;
            continue;
          }

          const senderEmail = fromAddr.address.toLowerCase();
          const senderName = fromAddr.name || "";
          const subject = envelope.subject || "(no subject)";
          console.log(`[IMAP Poller] Checking email from: ${senderEmail} | subject: "${subject}"`);

          // Skip if sender is not a known lead
          if (!leadEmailSet.has(senderEmail)) {
            console.log(`[IMAP Poller] → No matching lead for ${senderEmail}`);
            result.skipped++;
            result.details.push({
              from: senderEmail,
              subject,
              status: "skipped_no_lead",
            });
            // Still mark as seen so we don't re-check it
            await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
            continue;
          }

          // Check for duplicate (message already in inbox)
          const messageId = envelope.messageId || undefined;
          if (messageId) {
            const [existing] = await db
              .select({ id: inboxMessages.id })
              .from(inboxMessages)
              .where(eq(inboxMessages.messageId, messageId))
              .limit(1);

            if (existing) {
              result.skipped++;
              result.details.push({
                from: senderEmail,
                subject,
                status: "skipped_duplicate",
              });
              await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
              continue;
            }
          }

          // Parse message body and strip quoted reply chains
          let textBody = "";
          let htmlBody: string | undefined;

          if (message.source) {
            const { simpleParser } = await import("mailparser");
            const parsed = await simpleParser(message.source);
            textBody = stripEmailQuotes(parsed.text || "");
            htmlBody = parsed.html || undefined;
          }

          // Build IncomingEmail for processReply()
          const incomingEmail: IncomingEmail = {
            from: senderName ? `${senderName} <${senderEmail}>` : senderEmail,
            to: toAddr?.address || process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "",
            subject,
            body: textBody,
            htmlBody: htmlBody || undefined,
            messageId,
            inReplyTo: envelope.inReplyTo || undefined,
            receivedAt: envelope.date ? new Date(envelope.date) : new Date(),
          };

          // Process through existing pipeline
          const processResult = await processReply(incomingEmail);

          if (processResult.success) {
            result.processed++;
            result.details.push({
              from: senderEmail,
              subject,
              status: "processed",
            });
          } else {
            result.errors++;
            result.details.push({
              from: senderEmail,
              subject,
              status: "error",
              error: processResult.error,
            });
          }

          // Mark as seen after processing
          await client.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
        } catch (msgError) {
          result.errors++;
          console.error("[IMAP Poller] Error processing message:", msgError);
        }
      }
    } finally {
      lock.release();
    }

    console.log(
      `[IMAP Poller] Done: ${result.processed} processed, ${result.skipped} skipped, ${result.errors} errors`
    );

    return result;
  } catch (error) {
    console.error("[IMAP Poller] Connection error:", error);
    throw error;
  } finally {
    await client.logout().catch(() => {});
  }
}
