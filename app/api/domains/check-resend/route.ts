import { NextResponse } from "next/server";

/**
 * GET /api/domains/check-resend
 *
 * Check if Resend API key is configured
 */
export async function GET() {
  const configured = !!(
    process.env.RESEND_API_KEY &&
    process.env.RESEND_API_KEY !== "re_..." &&
    process.env.RESEND_API_KEY.startsWith("re_")
  );

  return NextResponse.json({ configured });
}
