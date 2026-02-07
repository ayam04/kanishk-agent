import { NextRequest, NextResponse } from "next/server";
import { db, leads } from "@/lib/db";
import { eq, inArray, and, isNull, or, like, sql } from "drizzle-orm";
import { verifyEmails, getVerificationStats } from "@/lib/services/email-verify";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { leadIds, verifyAll } = body;

    let leadsToVerify;

    if (verifyAll) {
      leadsToVerify = await db
        .select({ id: leads.id, email: leads.email })
        .from(leads)
        .where(
          and(
            eq(leads.emailVerified, false),
            or(
              isNull(leads.email),
              like(leads.email, "%@%.%")
            )
          )
        );

      leadsToVerify = leadsToVerify.filter(
        (l) => l.email && !l.email.includes("@placeholder")
      );
    } else if (leadIds && Array.isArray(leadIds) && leadIds.length > 0) {
      leadsToVerify = await db
        .select({ id: leads.id, email: leads.email })
        .from(leads)
        .where(inArray(leads.id, leadIds));

      leadsToVerify = leadsToVerify.filter(
        (l) => l.email && !l.email.includes("@placeholder")
      );
    } else {
      return NextResponse.json(
        { error: "Provide leadIds array or set verifyAll: true" },
        { status: 400 }
      );
    }

    if (leadsToVerify.length === 0) {
      return NextResponse.json({
        message: "No leads to verify",
        verified: 0,
        stats: {
          total: 0,
          valid: 0,
          invalid: 0,
          disposable: 0,
          noMxRecord: 0,
          syntaxErrors: 0,
        },
      });
    }

    const emails = leadsToVerify.map((l) => l.email).filter(Boolean) as string[];

    console.log(`[Email Verify] Verifying ${emails.length} emails...`);

    const results = await verifyEmails(emails);

    const resultMap = new Map(results.map((r) => [r.email, r]));

    const validLeadIds: string[] = [];
    const invalidLeadIds: string[] = [];
    const updateDetails: Array<{ id: string; email: string; isValid: boolean; reason: string }> = [];

    for (const lead of leadsToVerify) {
      if (!lead.email) continue;
      const result = resultMap.get(lead.email.toLowerCase());
      if (!result) continue;

      if (result.isValid) {
        validLeadIds.push(lead.id);
      } else {
        invalidLeadIds.push(lead.id);
      }
      updateDetails.push({
        id: lead.id,
        email: lead.email,
        isValid: result.isValid,
        reason: result.reason,
      });
    }

    const batchUpdates = [];
    if (validLeadIds.length > 0) {
      batchUpdates.push(
        db.update(leads)
          .set({ emailVerified: true, updatedAt: new Date() })
          .where(inArray(leads.id, validLeadIds))
      );
    }
    if (invalidLeadIds.length > 0) {
      batchUpdates.push(
        db.update(leads)
          .set({ emailVerified: false, updatedAt: new Date() })
          .where(inArray(leads.id, invalidLeadIds))
      );
    }
    await Promise.all(batchUpdates);

    const validUpdates = updateDetails;
    const stats = getVerificationStats(results);

    console.log(
      `[Email Verify] Complete: ${stats.valid} valid, ${stats.invalid} invalid`
    );

    return NextResponse.json({
      message: `Verified ${validUpdates.length} emails`,
      verified: validUpdates.length,
      stats,
      results: validUpdates,
    });
  } catch (error) {
    console.error("[Email Verify] Error:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Verification failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const result = await db
      .select({
        total: sql<number>`count(*)::int`,
        withEmail: sql<number>`count(*) filter (where ${leads.email} is not null and ${leads.email} not like '%@placeholder%')::int`,
        verified: sql<number>`count(*) filter (where ${leads.emailVerified} = true)::int`,
      })
      .from(leads);

    const { total, withEmail, verified } = result[0] || { total: 0, withEmail: 0, verified: 0 };

    return NextResponse.json({
      total,
      withEmail,
      verified,
      unverified: withEmail - verified,
      noEmail: total - withEmail,
    });
  } catch (error) {
    console.error("[Email Verify Stats] Error:", error);

    return NextResponse.json(
      { error: "Failed to get stats" },
      { status: 500 }
    );
  }
}
