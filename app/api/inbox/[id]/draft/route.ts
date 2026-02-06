import { NextRequest, NextResponse } from "next/server";
import { db, inboxMessages, leads } from "@/lib/db";
import { eq } from "drizzle-orm";
import { generateDraftReply, detectMeetingReadiness } from "@/lib/ai/draft-reply";
import { getSchedulingUrl } from "@/lib/services/calendly-client";

/**
 * POST /api/inbox/[id]/draft
 * Generate AI draft reply for a message
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Get message with lead info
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

    // Get conversation history (previous messages in thread)
    const threadMessages = await db
      .select()
      .from(inboxMessages)
      .where(eq(inboxMessages.leadId, lead.id))
      .orderBy(inboxMessages.receivedAt);

    // Transform to Message type
    const previousMessages = threadMessages.map(m => ({
      direction: m.direction as "inbound" | "outbound",
      subject: m.subject,
      body: m.body,
      date: m.receivedAt,
    }));

    // Get our last outbound message
    const lastOutboundMessage = threadMessages
      .filter(m => m.direction === "outbound")
      .pop();

    // Detect meeting readiness
    const meetingReadiness = await detectMeetingReadiness({
      incomingMessage: message.body,
      previousMessages,
      ourLastMessage: lastOutboundMessage?.body,
    });

    // Get Calendly URL if meeting is ready
    let calendlyUrl: string | undefined;
    if (meetingReadiness.readiness === "ready" && process.env.CALENDLY_API_KEY) {
      try {
        calendlyUrl = await getSchedulingUrl();
      } catch (error) {
        console.error("Failed to get Calendly URL:", error);
      }
    }

    // Generate draft reply
    const draft = await generateDraftReply({
      lead,
      incomingMessage: message.body,
      previousMessages,
    });

    // Save draft to message
    await db
      .update(inboxMessages)
      .set({ aiDraftReply: draft })
      .where(eq(inboxMessages.id, id));

    return NextResponse.json({
      draft,
      meetingReadiness,
      calendlyUrl,
    });
  } catch (error) {
    console.error("[Inbox] Error generating draft:", error);
    return NextResponse.json(
      { error: "Failed to generate draft" },
      { status: 500 }
    );
  }
}
