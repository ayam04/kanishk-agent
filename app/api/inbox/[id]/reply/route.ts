import { NextRequest, NextResponse } from "next/server";
import { db, inboxMessages, leads, sendingDomains, meetings } from "@/lib/db";
import { eq } from "drizzle-orm";
import { sendReply } from "@/lib/services/email-sender";
import {
  createMeetingInviteAttachment,
  createCalendarAlternative,
} from "@/lib/services/calendar-invite";
import { generateMeetingPrep } from "@/lib/ai/meeting-prep";
import { syncLeadToNotion } from "@/lib/services/notion-client";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      body: replyBody,
      subject: customSubject,
      meetingTime,
      meetingDuration,
      meetingTitle,
    } = body;

    if (!replyBody) {
      return NextResponse.json(
        { error: "Reply body is required" },
        { status: 400 }
      );
    }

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

    const [domain] = await db
      .select()
      .from(sendingDomains)
      .where(eq(sendingDomains.isActive, true))
      .limit(1);

    const fromName = process.env.SMTP_FROM_NAME || process.env.SMTP_USER || "";
    const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "";

    if (!fromEmail) {
      return NextResponse.json(
        { error: "No sending identity available. Please configure SMTP settings or add a domain." },
        { status: 500 }
      );
    }

    const subject = customSubject ||
      (message.subject.startsWith("Re:") ? message.subject : `Re: ${message.subject}`);

    let icsAttachment: { filename: string; content: string; contentType: string } | undefined;
    let icsAlternative: { contentType: string; content: string } | undefined;
    let meetingId: string | undefined;

    if (meetingTime) {
      const startTime = new Date(meetingTime);
      const duration = meetingDuration || 30;
      const title = meetingTitle || `Call with ${lead.firstName} ${lead.lastName}`;

      meetingId = crypto.randomUUID();

      const inviteOptions = {
        meetingId,
        title,
        startTime,
        durationMinutes: duration,
        description: `Meeting scheduled via Peach AI SDR`,
        organizerName: fromName,
        organizerEmail: fromEmail,
        attendeeName: `${lead.firstName} ${lead.lastName}`,
        attendeeEmail: lead.email,
      };

      icsAttachment = createMeetingInviteAttachment(inviteOptions);
      icsAlternative = createCalendarAlternative(inviteOptions);
    }

    const { messageId: sentMessageId, error } = await sendReply({
      from: `${fromName} <${fromEmail}>`,
      to: message.fromEmail,
      subject,
      text: replyBody,
      inReplyTo: message.messageId || undefined,
      icsAttachment,
      icsAlternative,
    });

    if (error) {
      console.error("[Reply] SMTP error:", error);
      return NextResponse.json(
        { error: error || "Failed to send reply" },
        { status: 500 }
      );
    }

    if (domain) {
      await db
        .update(sendingDomains)
        .set({ sentToday: (domain.sentToday || 0) + 1 })
        .where(eq(sendingDomains.id, domain.id));
    }

    await db.insert(inboxMessages).values({
      leadId: lead.id,
      sequenceId: message.sequenceId,
      direction: "outbound",
      fromEmail,
      toEmail: message.fromEmail,
      subject,
      body: replyBody,
      threadId: message.threadId,
      inReplyTo: message.messageId,
      messageId: sentMessageId,
      isRead: true,
    });

    await db
      .update(inboxMessages)
      .set({ aiDraftApproved: true })
      .where(eq(inboxMessages.id, id));

    let meetingCreated = false;
    if (meetingTime && meetingId) {
      const startTime = new Date(meetingTime);
      const duration = meetingDuration || 30;
      const endTime = new Date(startTime.getTime() + duration * 60 * 1000);
      const title = meetingTitle || `Call with ${lead.firstName} ${lead.lastName}`;

      let prepDocument = null;
      try {
        prepDocument = await generateMeetingPrep({
          firstName: lead.firstName,
          lastName: lead.lastName,
          jobTitle: lead.jobTitle,
          email: lead.email,
          schoolName: lead.schoolName,
          schoolWebsite: lead.schoolWebsite,
          schoolCountry: lead.schoolCountry,
          curriculum: lead.curriculum as string[],
          annualFeesUsd: lead.annualFeesUsd,
          studentCount: lead.studentCount,
          deviceAccess: lead.deviceAccess,
          researchSummary: lead.researchSummary,
          leadScore: lead.leadScore,
          scoreReasons: lead.scoreReasons as string[],
        });
      } catch (prepError) {
        console.error("[Reply] Failed to generate meeting prep:", prepError);
      }

      await db.insert(meetings).values({
        id: meetingId,
        leadId: lead.id,
        scheduledAt: startTime,
        endTime,
        eventName: title,
        status: "scheduled",
        prepDocument,
      });

      await db
        .update(leads)
        .set({
          status: "meeting_booked",
          updatedAt: new Date(),
        })
        .where(eq(leads.id, lead.id));

      meetingCreated = true;

      console.log(
        `[Reply] Meeting scheduled for lead ${lead.id} at ${startTime.toISOString()}`
      );
    } else {
      await db
        .update(leads)
        .set({
          status: "replied",
          updatedAt: new Date(),
        })
        .where(eq(leads.id, lead.id));
    }

    if (process.env.NOTION_API_KEY) {
      syncLeadToNotion(lead.id).catch((err) => {
        console.error("Notion sync error:", err);
      });
    }

    return NextResponse.json({
      success: true,
      messageId: sentMessageId,
      meetingCreated,
      meetingId,
    });
  } catch (error) {
    console.error("[Inbox] Error sending reply:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send reply" },
      { status: 500 }
    );
  }
}
