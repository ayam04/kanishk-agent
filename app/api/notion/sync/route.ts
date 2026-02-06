import { NextRequest, NextResponse } from "next/server";
import { syncLeadToNotion, testNotionConnection } from "@/lib/services/notion-client";

/**
 * POST /api/notion/sync
 * Sync a lead to Notion CRM
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { leadId } = body;

    if (!leadId) {
      return NextResponse.json(
        { error: "leadId is required" },
        { status: 400 }
      );
    }

    const result = await syncLeadToNotion(leadId);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Sync failed" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      companyPageId: result.companyPageId,
      contactPageId: result.contactPageId,
      taskPageId: result.taskPageId,
    });
  } catch (error) {
    console.error("[API] Notion sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/notion/sync
 * Test Notion connection and database access
 */
export async function GET() {
  try {
    const result = await testNotionConnection();

    return NextResponse.json(result);
  } catch (error) {
    console.error("[API] Notion connection test error:", error);
    return NextResponse.json(
      {
        connected: false,
        databases: { company: false, crm: false, tasks: false },
        error: error instanceof Error ? error.message : "Connection test failed",
      },
      { status: 500 }
    );
  }
}
