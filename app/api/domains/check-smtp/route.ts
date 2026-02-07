import { NextResponse } from "next/server";

/**
 * GET /api/domains/check-smtp
 *
 * Check if SMTP email sending is configured
 */
export async function GET() {
  const configured = !!(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );

  return NextResponse.json({ configured });
}
