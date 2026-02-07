import { NextRequest, NextResponse } from "next/server";
import { db, emailSequences, leads } from "@/lib/db";
import { desc, eq, inArray, sql } from "drizzle-orm";

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const { ids } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "No sequence IDs provided" },
        { status: 400 }
      );
    }

    const deleted = await db
      .delete(emailSequences)
      .where(inArray(emailSequences.id, ids))
      .returning({ id: emailSequences.id });

    return NextResponse.json({
      message: `Deleted ${deleted.length} sequences`,
      deletedCount: deleted.length,
    });
  } catch (error) {
    console.error("[Sequences] Error deleting:", error);
    return NextResponse.json(
      { error: "Failed to delete sequences" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "100", 10), 500);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const [sequences, countResult] = await Promise.all([
      db
        .select({
          id: emailSequences.id,
          leadId: emailSequences.leadId,
          primaryAngle: emailSequences.primaryAngle,
          secondaryAngle: emailSequences.secondaryAngle,
          tertiaryAngle: emailSequences.tertiaryAngle,
          email1Subject: emailSequences.email1Subject,
          email1Body: emailSequences.email1Body,
          email2Subject: emailSequences.email2Subject,
          email2Body: emailSequences.email2Body,
          email3Subject: emailSequences.email3Subject,
          email3Body: emailSequences.email3Body,
          email4Subject: emailSequences.email4Subject,
          email4Body: emailSequences.email4Body,
          email5Subject: emailSequences.email5Subject,
          email5Body: emailSequences.email5Body,
          status: emailSequences.status,
          currentEmail: emailSequences.currentEmail,
          nextSendAt: emailSequences.nextSendAt,
          createdAt: emailSequences.createdAt,
          leadFirstName: leads.firstName,
          leadLastName: leads.lastName,
          leadEmail: leads.email,
          leadJobTitle: leads.jobTitle,
          leadSchoolName: leads.schoolName,
        })
        .from(emailSequences)
        .leftJoin(leads, eq(emailSequences.leadId, leads.id))
        .orderBy(desc(emailSequences.createdAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(emailSequences),
    ]);

    const transformedSequences = sequences.map((seq) => ({
      id: seq.id,
      leadId: seq.leadId,
      primaryAngle: seq.primaryAngle,
      secondaryAngle: seq.secondaryAngle,
      tertiaryAngle: seq.tertiaryAngle,
      email1Subject: seq.email1Subject,
      email1Body: seq.email1Body,
      email2Subject: seq.email2Subject,
      email2Body: seq.email2Body,
      email3Subject: seq.email3Subject,
      email3Body: seq.email3Body,
      email4Subject: seq.email4Subject,
      email4Body: seq.email4Body,
      email5Subject: seq.email5Subject,
      email5Body: seq.email5Body,
      status: seq.status,
      currentEmail: seq.currentEmail,
      nextSendAt: seq.nextSendAt,
      createdAt: seq.createdAt,
      lead: {
        firstName: seq.leadFirstName,
        lastName: seq.leadLastName,
        email: seq.leadEmail,
        jobTitle: seq.leadJobTitle,
        schoolName: seq.leadSchoolName,
      },
    }));

    return NextResponse.json({
      sequences: transformedSequences,
      total: countResult[0]?.count ?? 0,
      limit,
      offset,
    });
  } catch (error) {
    console.error("[Sequences] Error fetching:", error);
    return NextResponse.json(
      { error: "Failed to fetch sequences" },
      { status: 500 }
    );
  }
}
