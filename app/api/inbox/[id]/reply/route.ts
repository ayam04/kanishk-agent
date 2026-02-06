import { NextRequest, NextResponse } from "next/server";
import { db, inboxMessages, leads, sendingDomains } from "@/lib/db";
import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { syncLeadToNotion } from "@/lib/services/notion-client";

// Lazy initialization to avoid build-time errors
let resendClient: Resend | null = null;
function getResend(): Resend {
  if (!resendClient) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY not configured");
    }
    resendClient = new Resend(process.env.RESEND_API_KEY);
  }
  return resendClient;
}

/**
 * POST /api/inbox/[id]/reply
 * Send reply to a message
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { body: replyBody, subject: customSubject } = body;

    if (!replyBody) {
      return NextResponse.json(
        { error: "Reply body is required" },
        { status: 400 }
      );
    }

    // Get original message with lead
    const [result] = await db
      .select({
        message: inboxMessages,
        lead: leads,
      })
      .from(inboxMessages)
      .innerJoin(leads, eq(inboxMessages.leadId, leads.id))
      .where(eq(inboxMessages.id, id));

    if (!result) {
      return NextResponse.json(
        { error: "Message not found" },
        { status: 404 }
      );
    }

    const { message, lead } = result;

    // Get first active sending domain
    const [domain] = await db
      .select()
      .from(sendingDomains)
      .where(eq(sendingDomains.isActive, true))
      .limit(1);

    if (!domain) {
      return NextResponse.json(
        { error: "No sending domain available. Please configure one in settings." },
        { status: 500 }
      );
    }

    // Create reply subject (add Re: if not already there)
    const subject = customSubject ||
      (message.subject.startsWith("Re:") ? message.subject : `Re: ${message.subject}`);

    // Send reply via Resend
    const { data, error } = await getResend().emails.send({
      from: `${domain.fromName} <${domain.fromEmail}>`,
      to: message.fromEmail,
      subject,
      text: replyBody,
      headers: message.messageId ? {
        "In-Reply-To": message.messageId,
        "References": message.messageId,
      } : undefined,
    });

    if (error) {
      console.error("[Reply] Resend error:", error);
      return NextResponse.json(
        { error: error.message || "Failed to send reply" },
        { status: 500 }
      );
    }

    // Update domain counter
    await db
      .update(sendingDomains)
      .set({ sentToday: (domain.sentToday || 0) + 1 })
      .where(eq(sendingDomains.id, domain.id));

    // Save outbound message
    await db.insert(inboxMessages).values({
      leadId: lead.id,
      sequenceId: message.sequenceId,
      direction: "outbound",
      fromEmail: domain.fromEmail,
      toEmail: message.fromEmail,
      subject,
      body: replyBody,
      threadId: message.threadId,
      inReplyTo: message.messageId,
      messageId: data?.id,
      isRead: true,
    });

    // Mark original as handled (approved draft)
    await db
      .update(inboxMessages)
      .set({ aiDraftApproved: true })
      .where(eq(inboxMessages.id, id));

    // Update lead status
    await db
      .update(leads)
      .set({
        status: "replied",
        updatedAt: new Date()
      })
      .where(eq(leads.id, lead.id));

    // Sync to Notion if configured
    if (process.env.NOTION_API_KEY) {
      syncLeadToNotion(lead.id).catch((err) => {
        console.error("Notion sync error:", err);
      });
    }

    return NextResponse.json({
      success: true,
      messageId: data?.id,
    });
  } catch (error) {
    console.error("[Inbox] Error sending reply:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send reply" },
      { status: 500 }
    );
  }
}
