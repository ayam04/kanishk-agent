import { NextRequest, NextResponse } from "next/server";
import { db, leads, emailHistory, type NewLead } from "@/lib/db";
import { eq, desc, inArray, and, sql, type SQL } from "drizzle-orm";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");
    const limit = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const conditions: SQL[] = [];
    if (status) {
      conditions.push(eq(leads.status, status as any));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [allLeads, countResult] = await Promise.all([
      db
        .select()
        .from(leads)
        .where(whereClause)
        .orderBy(desc(leads.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(leads)
        .where(whereClause),
    ]);

    return NextResponse.json({
      leads: allLeads,
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    });
  } catch (error) {
    console.error("Error fetching leads:", error);
    return NextResponse.json(
      { error: "Failed to fetch leads" },
      { status: 500 }
    );
  }
}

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

    const leadsToDelete = await db
      .select({ email: leads.email })
      .from(leads)
      .where(inArray(leads.id, ids));

    const emails = leadsToDelete.map((l) => l.email.toLowerCase());

    const deleted = await db
      .delete(leads)
      .where(inArray(leads.id, ids))
      .returning({ id: leads.id });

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
