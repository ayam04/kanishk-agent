import { NextResponse } from "next/server";
import { db, leads, inboxMessages, meetings } from "@/lib/db";
import { sql, desc, eq } from "drizzle-orm";

export async function GET() {
  try {
    const [leadsByStatus, emailCounts, meetingCounts, recentActivity] =
      await Promise.all([
        db
          .select({
            status: leads.status,
            count: sql<number>`count(*)::int`,
          })
          .from(leads)
          .groupBy(leads.status),

        db
          .select({
            direction: inboxMessages.direction,
            count: sql<number>`count(*)::int`,
          })
          .from(inboxMessages)
          .groupBy(inboxMessages.direction),

        db
          .select({
            status: meetings.status,
            count: sql<number>`count(*)::int`,
          })
          .from(meetings)
          .groupBy(meetings.status),

        db
          .select({
            direction: inboxMessages.direction,
            subject: inboxMessages.subject,
            receivedAt: inboxMessages.receivedAt,
            firstName: leads.firstName,
            lastName: leads.lastName,
          })
          .from(inboxMessages)
          .innerJoin(leads, eq(inboxMessages.leadId, leads.id))
          .orderBy(desc(inboxMessages.receivedAt))
          .limit(5),
      ]);

    const byStatus: Record<string, number> = {};
    let totalLeads = 0;
    for (const row of leadsByStatus) {
      byStatus[row.status ?? "new"] = row.count;
      totalLeads += row.count;
    }

    let emailsSent = 0;
    let replies = 0;
    for (const row of emailCounts) {
      if (row.direction === "outbound") emailsSent = row.count;
      if (row.direction === "inbound") replies = row.count;
    }

    let meetingsBooked = 0;
    for (const row of meetingCounts) {
      if (row.status === "scheduled" || row.status === "completed") {
        meetingsBooked += row.count;
      }
    }

    return NextResponse.json({
      leads: { total: totalLeads, byStatus },
      emailsSent,
      replies,
      meetingsBooked,
      recentActivity: recentActivity.map((r) => ({
        type: r.direction,
        leadName: `${r.firstName} ${r.lastName}`,
        subject: r.subject,
        date: r.receivedAt,
      })),
    });
  } catch (error) {
    console.error("[Dashboard] Error fetching stats:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard stats" },
      { status: 500 }
    );
  }
}
