import { NextRequest, NextResponse } from "next/server";
import { db, leads, type NewLead } from "@/lib/db";
import { eq, desc } from "drizzle-orm";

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

    const results = await Promise.all(
      ids.map(async (id: string) => {
        const [updated] = await db
          .update(leads)
          .set({ ...updates, updatedAt: new Date() })
          .where(eq(leads.id, id))
          .returning();
        return updated;
      })
    );

    return NextResponse.json({ leads: results });
  } catch (error) {
    console.error("Error updating leads:", error);
    return NextResponse.json(
      { error: "Failed to update leads" },
      { status: 500 }
    );
  }
}
