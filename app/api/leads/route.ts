import { NextRequest, NextResponse } from "next/server";
import { db, leads, emailHistory, type NewLead } from "@/lib/db";
import { eq, desc, inArray } from "drizzle-orm";

// GET /api/leads - List all leads
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");

    let allLeads;

    // Filter by status if provided
    if (status) {
      allLeads = await db
        .select()
        .from(leads)
        .where(eq(leads.status, status as any))
        .orderBy(desc(leads.createdAt));
    } else {
      allLeads = await db
        .select()
        .from(leads)
        .orderBy(desc(leads.createdAt));
    }

    return NextResponse.json({ leads: allLeads });
  } catch (error) {
    console.error("Error fetching leads:", error);
    return NextResponse.json(
      { error: "Failed to fetch leads" },
      { status: 500 }
    );
  }
}

// POST /api/leads - Create a new lead
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const newLead: NewLead = {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      emailVerified: body.emailVerified || false,
      linkedinUrl: body.linkedinUrl,
      phone: body.phone,
      jobTitle: body.jobTitle,
      schoolName: body.schoolName,
      schoolWebsite: body.schoolWebsite,
      schoolCountry: body.schoolCountry,
      schoolRegion: body.schoolRegion,
      curriculum: body.curriculum || [],
      annualFeesUsd: body.annualFeesUsd,
      studentCount: body.studentCount,
      deviceAccess: body.deviceAccess,
      schoolType: body.schoolType,
      recentNews: body.recentNews || [],
      aiPolicy: body.aiPolicy,
      strategicPriorities: body.strategicPriorities || [],
      researchSummary: body.researchSummary,
      status: "new",
    };

    const [created] = await db.insert(leads).values(newLead).returning();

    return NextResponse.json({ lead: created }, { status: 201 });
  } catch (error) {
    console.error("Error creating lead:", error);
    return NextResponse.json(
      { error: "Failed to create lead" },
      { status: 500 }
    );
  }
}

// DELETE /api/leads - Bulk delete leads
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const { ids } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "No lead IDs provided" },
        { status: 400 }
      );
    }

    // Get emails of leads being deleted (for email_history cleanup)
    const leadsToDelete = await db
      .select({ email: leads.email })
      .from(leads)
      .where(inArray(leads.id, ids));

    const emails = leadsToDelete.map((l) => l.email.toLowerCase());

    // Delete the leads (cascades to sequences, messages, meetings, etc.)
    const deleted = await db
      .delete(leads)
      .where(inArray(leads.id, ids))
      .returning({ id: leads.id });

    // Also remove from email_history so the email isn't flagged as duplicate in future searches
    if (emails.length > 0) {
      await db
        .delete(emailHistory)
        .where(inArray(emailHistory.email, emails));
    }

    return NextResponse.json({
      message: `Deleted ${deleted.length} leads`,
      deletedCount: deleted.length,
    });
  } catch (error) {
    console.error("Error deleting leads:", error);
    return NextResponse.json(
      { error: "Failed to delete leads" },
      { status: 500 }
    );
  }
}

// PATCH /api/leads - Bulk update leads
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { ids, updates } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "No lead IDs provided" },
        { status: 400 }
      );
    }

    const results = await db
      .update(leads)
      .set({ ...updates, updatedAt: new Date() })
      .where(inArray(leads.id, ids))
      .returning();

    return NextResponse.json({ leads: results });
  } catch (error) {
    console.error("Error updating leads:", error);
    return NextResponse.json(
      { error: "Failed to update leads" },
      { status: 500 }
    );
  }
}
