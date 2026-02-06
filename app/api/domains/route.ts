import { NextRequest, NextResponse } from "next/server";
import { db, sendingDomains, type NewSendingDomain } from "@/lib/db";
import { eq } from "drizzle-orm";
import { getDomainStats } from "@/lib/services/email-sender";

/**
 * GET /api/domains
 *
 * List all sending domains with stats
 */
export async function GET() {
  try {
    const stats = await getDomainStats();
    return NextResponse.json({ domains: stats });
  } catch (error) {
    console.error("[Domains] Error fetching:", error);
    return NextResponse.json(
      { error: "Failed to fetch domains" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/domains
 *
 * Create a new sending domain
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const { domain, fromEmail, fromName, warmupStartDate, isActive } = body;

    if (!domain || !fromEmail || !fromName) {
      return NextResponse.json(
        { error: "domain, fromEmail, and fromName are required" },
        { status: 400 }
      );
    }

    // Check if domain already exists
    const existing = await db
      .select()
      .from(sendingDomains)
      .where(eq(sendingDomains.domain, domain));

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Domain already exists" },
        { status: 409 }
      );
    }

    const newDomain: NewSendingDomain = {
      domain,
      fromEmail,
      fromName,
      warmupStartDate: warmupStartDate ? new Date(warmupStartDate) : new Date(),
      isActive: isActive ?? true,
      sentToday: 0,
      lastResetDate: new Date().toISOString().split("T")[0],
    };

    const [created] = await db
      .insert(sendingDomains)
      .values(newDomain)
      .returning();

    return NextResponse.json({ domain: created }, { status: 201 });
  } catch (error) {
    console.error("[Domains] Error creating:", error);
    return NextResponse.json(
      { error: "Failed to create domain" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/domains
 *
 * Update a sending domain
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { error: "Domain ID required" },
        { status: 400 }
      );
    }

    // Handle date conversion
    if (updates.warmupStartDate) {
      updates.warmupStartDate = new Date(updates.warmupStartDate);
    }

    const [updated] = await db
      .update(sendingDomains)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(sendingDomains.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Domain not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ domain: updated });
  } catch (error) {
    console.error("[Domains] Error updating:", error);
    return NextResponse.json(
      { error: "Failed to update domain" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/domains
 *
 * Delete a sending domain
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Domain ID required" },
        { status: 400 }
      );
    }

    await db.delete(sendingDomains).where(eq(sendingDomains.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Domains] Error deleting:", error);
    return NextResponse.json(
      { error: "Failed to delete domain" },
      { status: 500 }
    );
  }
}
