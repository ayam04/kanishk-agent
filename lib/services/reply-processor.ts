import { db, leads, emailSequences, inboxMessages } from "@/lib/db";
import { eq, or, sql, desc } from "drizzle-orm";
import { generateDraftReply } from "@/lib/ai/draft-reply";

export interface IncomingEmail {
  from: string;
  to: string;
  subject: string;
  body: string;
  htmlBody?: string;
  messageId?: string;
  inReplyTo?: string;
  threadId?: string;
  receivedAt?: Date;
}

export interface ProcessedReply {
  success: boolean;
  leadId?: string;
  sequenceId?: string;
  inboxMessageId?: string;
  aiDraftGenerated?: boolean;
  error?: string;
}

function extractEmail(fromField: string): string {
  const match = fromField.match(/<([^>]+)>/);
  return match ? match[1].toLowerCase() : fromField.toLowerCase();
}

export async function processReply(email: IncomingEmail): Promise<ProcessedReply> {
  try {
    const senderEmail = extractEmail(email.from);

    console.log(`[Reply Processor] Processing reply from: ${senderEmail}`);

    const [lead] = await db
      .select()
      .from(leads)
      .where(eq(leads.email, senderEmail));

    if (!lead) {
      console.log(`[Reply Processor] No lead found for: ${senderEmail}`);
      return {
        success: false,
        error: `No lead found for email: ${senderEmail}`,
      };
    }

    const [sequence] = await db
      .select()
      .from(emailSequences)
      .where(eq(emailSequences.leadId, lead.id));

    if (sequence && sequence.status === "active") {
      await db
        .update(emailSequences)
        .set({
          status: "stopped",
          stopReason: "Lead replied",
          updatedAt: new Date(),
        })
        .where(eq(emailSequences.id, sequence.id));

      console.log(`[Reply Processor] Stopped sequence ${sequence.id}`);
    }

    await db
      .update(leads)
      .set({
        status: "replied",
        updatedAt: new Date(),
      })
      .where(eq(leads.id, lead.id));

    let aiDraft: string | undefined;
    let aiDraftGenerated = false;

    try {
      const previousMessages = await db
        .select({
          direction: inboxMessages.direction,
          subject: inboxMessages.subject,
          body: inboxMessages.body,
          receivedAt: inboxMessages.receivedAt,
          createdAt: inboxMessages.createdAt,
        })
        .from(inboxMessages)
        .where(eq(inboxMessages.leadId, lead.id))
        .orderBy(desc(inboxMessages.receivedAt))
        .limit(10);

      aiDraft = await generateDraftReply({
        lead,
        incomingMessage: email.body,
        previousMessages: previousMessages.map((m) => ({
          direction: m.direction,
          subject: m.subject,
          body: m.body,
          date: m.receivedAt || m.createdAt,
        })),
      });
      aiDraftGenerated = true;
    } catch (error) {
      console.error("[Reply Processor] Failed to generate AI draft:", error);
    }

    const [inboxMessage] = await db
      .insert(inboxMessages)
      .values({
        leadId: lead.id,
        sequenceId: sequence?.id,
        direction: "inbound",
        fromEmail: senderEmail,
        toEmail: email.to,
        subject: email.subject,
        body: email.body,
        htmlBody: email.htmlBody,
        messageId: email.messageId,
        inReplyTo: email.inReplyTo,
        threadId: email.threadId,
        aiDraftReply: aiDraft,
        isRead: false,
        receivedAt: email.receivedAt || new Date(),
      })
      .returning();

    console.log(
      `[Reply Processor] Created inbox message ${inboxMessage.id} for lead ${lead.id}`
    );

    return {
      success: true,
      leadId: lead.id,
      sequenceId: sequence?.id,
      inboxMessageId: inboxMessage.id,
      aiDraftGenerated,
    };
  } catch (error) {
    console.error("[Reply Processor] Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

export async function markAsRead(
  messageId: string,
  userId?: string
): Promise<void> {
  const [message] = await db
    .select()
    .from(inboxMessages)
    .where(eq(inboxMessages.id, messageId));

  if (!message) return;

  const readBy = (message.readBy as string[]) || [];
  if (userId && !readBy.includes(userId)) {
    readBy.push(userId);
  }

  await db
    .update(inboxMessages)
    .set({
      isRead: true,
      readBy,
    })
    .where(eq(inboxMessages.id, messageId));
}

export async function getInboxStats(): Promise<{
  total: number;
  unread: number;
  withDraft: number;
}> {
  const result = await db
    .select({
      total: sql<number>`count(*)::int`,
      unread: sql<number>`count(*) filter (where not ${inboxMessages.isRead})::int`,
      withDraft: sql<number>`count(*) filter (where ${inboxMessages.aiDraftReply} is not null)::int`,
    })
    .from(inboxMessages)
    .where(eq(inboxMessages.direction, "inbound"));

  return result[0] || { total: 0, unread: 0, withDraft: 0 };
}
