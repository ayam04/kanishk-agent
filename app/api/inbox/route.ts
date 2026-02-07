import { NextRequest, NextResponse } from "next/server";
import { db, inboxMessages, leads } from "@/lib/db";
import { eq, desc, asc, and, like, SQL } from "drizzle-orm";
import { markAsRead, getInboxStats } from "@/lib/services/reply-processor";

/**
 * GET /api/inbox
 *
 * Get inbox messages with optional filters
 *
 * Query params:
 * - filter: "all" | "unread" | "starred"
 * - leadId: filter by specific lead
 * - thread: leadId to get full conversation thread (inbound + outbound)
 * - threadSubject: scope thread to a specific email subject/conversation
 * - limit: max messages to return (default 50)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filter = searchParams.get("filter") || "all";
    const leadId = searchParams.get("leadId");
    const threadLeadId = searchParams.get("thread");
    const threadSubject = searchParams.get("threadSubject");
    const limit = parseInt(searchParams.get("limit") || "50", 10);

    // Thread mode: return all messages (inbound + outbound) for a lead, scoped by subject
    if (threadLeadId) {
      const threadConditions: SQL[] = [eq(inboxMessages.leadId, threadLeadId)];

      // Scope to the specific email thread by normalized subject
      if (threadSubject) {
        const baseSubject = threadSubject.replace(/^(Re:\s*|Fwd:\s*|FW:\s*|RE:\s*)+/i, "").trim();
        // Match messages whose subject contains the base subject (handles Re: prefixes)
        threadConditions.push(like(inboxMessages.subject, `%${baseSubject}%`));
      }

      const threadMessages = await db
        .select({
          message: inboxMessages,
          lead: leads,
        })
        .from(inboxMessages)
        .innerJoin(leads, eq(inboxMessages.leadId, leads.id))
        .where(and(...threadConditions))
        .orderBy(asc(inboxMessages.receivedAt));

      return NextResponse.json({
        messages: threadMessages.map(({ message, lead }) => ({
          ...message,
          lead: {
            id: lead.id,
            firstName: lead.firstName,
            lastName: lead.lastName,
            email: lead.email,
            schoolName: lead.schoolName,
            jobTitle: lead.jobTitle,
          },
        })),
      });
    }

    // Inbox mode: only inbound messages
    const conditions: SQL[] = [eq(inboxMessages.direction, "inbound")];

    if (filter === "unread") {
      conditions.push(eq(inboxMessages.isRead, false));
    }

    if (leadId) {
      conditions.push(eq(inboxMessages.leadId, leadId));
    }

    // Execute query and stats in parallel
    const [messages, stats] = await Promise.all([
      db
        .select({
          message: inboxMessages,
          lead: leads,
        })
        .from(inboxMessages)
        .innerJoin(leads, eq(inboxMessages.leadId, leads.id))
        .where(and(...conditions))
        .orderBy(desc(inboxMessages.receivedAt))
        .limit(limit),
      getInboxStats(),
    ]);

    return NextResponse.json({
      messages: messages.map(({ message, lead }) => ({
        ...message,
        lead: {
          id: lead.id,
          firstName: lead.firstName,
          lastName: lead.lastName,
          email: lead.email,
          schoolName: lead.schoolName,
          jobTitle: lead.jobTitle,
        },
      })),
      stats,
    });
  } catch (error) {
    console.error("[Inbox] Error fetching messages:", error);
    return NextResponse.json(
      { error: "Failed to fetch messages" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/inbox
 *
 * Update message (mark read, assign, etc.)
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { messageId, markRead, assignTo } = body;

    if (!messageId) {
      return NextResponse.json(
        { error: "Message ID required" },
        { status: 400 }
      );
    }

    if (markRead) {
      await markAsRead(messageId);
    }

    if (assignTo !== undefined) {
      await db
        .update(inboxMessages)
        .set({ assignedTo: assignTo })
        .where(eq(inboxMessages.id, messageId));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Inbox] Error updating message:", error);
    return NextResponse.json(
      { error: "Failed to update message" },
      { status: 500 }
    );
  }
}
