import { NextRequest, NextResponse } from "next/server";
import { processReply } from "@/lib/services/reply-processor";
import { syncLeadToNotion } from "@/lib/services/notion-client";

/**
 * POST /api/webhooks/email
 *
 * Webhook endpoint for inbound email processing.
 * Can be used with any email forwarding service that sends
 * inbound emails as JSON webhooks.
 *
 * Expected payload:
 * {
 *   type: "email.received",
 *   data: { from, to, subject, text, html, email_id, in_reply_to, created_at }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    console.log("[Email Webhook] Received event:", body.type);

    if (body.type === "email.received") {
      const data = body.data;

      const result = await processReply({
        from: data.from,
        to: data.to,
        subject: data.subject,
        body: data.text || data.html || "",
        htmlBody: data.html,
        messageId: data.email_id,
        inReplyTo: data.in_reply_to,
        receivedAt: new Date(data.created_at),
      });

      if (result.success && result.leadId) {
        syncLeadToNotion(result.leadId).catch((err) => {
          console.error("[Email Webhook] Notion sync failed:", err);
        });
      }

      return NextResponse.json({
        success: result.success,
        message: result.success
          ? `Processed reply from lead ${result.leadId}`
          : result.error,
      });
    }

    return NextResponse.json({ success: true, event: body.type || "unknown" });
  } catch (error) {
    console.error("[Email Webhook] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/webhooks/email
 *
 * Verification endpoint for webhook setup
 */
export async function GET() {
  return NextResponse.json({
    status: "Email webhook endpoint active",
    timestamp: new Date().toISOString(),
  });
}
