import { NextRequest, NextResponse } from "next/server";
import { searchLeads, transformSaarthiLeads } from "@/lib/services/saarthi-client";

export const maxDuration = 200;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, limit } = body;

    if (!query || typeof query !== "string" || query.trim().length < 10) {
      return NextResponse.json(
        { error: "Please provide a more detailed search query (at least 10 characters)" },
        { status: 400 }
      );
    }

    console.log(`[Lead Search] Starting search for: "${query}" (limit: ${limit || "none"})`);
    const startTime = Date.now();

    const response = await searchLeads({ query: query.trim(), limit: limit || undefined });

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[Lead Search] Found ${response.data.length} leads in ${duration}s`);

    const transformedLeads = transformSaarthiLeads(response.data);

    const searchEmails = response.data
      .map((d: any) => d.email?.toLowerCase())
      .filter(Boolean) as string[];

    let existingEmailSet = new Set<string>();

    if (searchEmails.length > 0) {
      const { db, emailHistory, leads } = await import("@/lib/db");
      const { inArray } = await import("drizzle-orm");

      const [existingHistory, existingLeads] = await Promise.all([
        db.select({ email: emailHistory.email })
          .from(emailHistory)
          .where(inArray(emailHistory.email, searchEmails)),
        db.select({ email: leads.email })
          .from(leads)
          .where(inArray(leads.email, searchEmails)),
      ]);

      existingEmailSet = new Set([
        ...existingHistory.map(e => e.email.toLowerCase()),
        ...existingLeads.map(e => e.email.toLowerCase()),
      ]);
    }

    const previewLeads = response.data.map((original, index) => {
      const email = original.email?.toLowerCase() || "";
      const isDuplicate = email ? existingEmailSet.has(email) : false;
      const transformed = transformedLeads[index];

      return {
        name: original.name,
        title: original.title,
        originalEmail: original.email,
        phone: original.contact_number,
        schoolName: original.school_name,
        location: original.location,
        website: original.website,
        reason: original.selection_reason,
        confidence: original.confidence,
        isDuplicate,
        firstName: transformed.firstName,
        lastName: transformed.lastName,
        email: transformed.email,
        jobTitle: transformed.jobTitle,
        schoolWebsite: transformed.schoolWebsite,
        schoolCountry: transformed.schoolCountry,
        schoolRegion: transformed.schoolRegion,
        researchSummary: transformed.researchSummary,
        leadScore: transformed.leadScore,
      };
    });

    const uniqueLeads = previewLeads.filter(l => !l.isDuplicate);
    const duplicateCount = previewLeads.length - uniqueLeads.length;

    return NextResponse.json({
      leads: uniqueLeads,
      total: uniqueLeads.length,
      duplicatesRemoved: duplicateCount,
      query: query,
      duration: `${duration}s`,
    });

  } catch (error) {
    console.error("[Lead Search] Error:", error);

    const message = error instanceof Error ? error.message : "Search failed";

    if (message.includes("timed out")) {
      return NextResponse.json(
        { error: message },
        { status: 504 }
      );
    }

    if (message.includes("404")) {
      return NextResponse.json(
        {
          error: "AI Search is not configured. Please set LEAD_API_URL in your environment variables or use CSV import instead.",
          hint: "Add LEAD_API_URL=your-api-url to .env.local"
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
