import { NextResponse } from "next/server";
import { pollForReplies } from "@/lib/services/imap-poller";

export const maxDuration = 60;

export async function GET() {
  try {
    const result = await pollForReplies();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("[Poll Emails] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
