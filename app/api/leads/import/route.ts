import { NextRequest, NextResponse } from "next/server";
import { db, leads, emailHistory, type NewLead } from "@/lib/db";
import {
  parseCSVContent,
  autoDetectMappings,
  transformToLeads,
  validateLeads,
  deduplicateLeads,
} from "@/lib/utils/csv-parser";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    let leadsToImport: Array<Record<string, unknown>> = [];
    let source = "manual";

    if (contentType.includes("application/json")) {
      const body = await request.json();

      if (!body.leads || !Array.isArray(body.leads)) {
        return NextResponse.json(
          { error: "No leads provided" },
          { status: 400 }
        );
      }

      leadsToImport = body.leads;
      source = body.source || "search";

    } else if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const mappingsStr = formData.get("mappings") as string | null;

      if (!file) {
        return NextResponse.json(
          { error: "No file provided" },
          { status: 400 }
        );
      }

      const filename = file.name;
      let content: string | ArrayBuffer;

      if (filename.endsWith(".csv")) {
        content = await file.text();
      } else {
        content = await file.arrayBuffer();
      }

      const parsed = parseCSVContent(content, filename);

      if (parsed.rows.length === 0) {
        return NextResponse.json(
          { error: "File is empty or could not be parsed" },
          { status: 400 }
        );
      }

      const mappings = mappingsStr
        ? JSON.parse(mappingsStr)
        : autoDetectMappings(parsed.headers);

      leadsToImport = transformToLeads(parsed.rows, mappings);
      source = "csv";

    } else {
      return NextResponse.json(
        { error: "Invalid content type. Use multipart/form-data for files or application/json for search results" },
        { status: 400 }
      );
    }

    const { valid, invalid } = validateLeads(leadsToImport);

    if (valid.length === 0) {
      return NextResponse.json(
        {
          error: "No valid leads to import",
          invalid: invalid.slice(0, 10),
          totalInvalid: invalid.length,
        },
        { status: 400 }
      );
    }

    const uniqueLeads = deduplicateLeads(valid);
    const duplicatesRemoved = valid.length - uniqueLeads.length;

    const leadsForDb: NewLead[] = uniqueLeads.map((lead) => ({
      firstName: String(lead.firstName || ""),
      lastName: String(lead.lastName || ""),
      email: lead.email ? String(lead.email) : `pending-${Date.now()}-${Math.random().toString(36).slice(2)}@placeholder.local`,
      emailVerified: false,
      linkedinUrl: lead.linkedinUrl ? String(lead.linkedinUrl) : undefined,
      phone: lead.phone ? String(lead.phone) : undefined,
      jobTitle: String(lead.jobTitle || "Unknown"),
      schoolName: String(lead.schoolName || "Unknown"),
      schoolWebsite: lead.schoolWebsite ? String(lead.schoolWebsite) : undefined,
      schoolCountry: lead.schoolCountry ? String(lead.schoolCountry) : undefined,
      schoolRegion: lead.schoolRegion ? String(lead.schoolRegion) : undefined,
      curriculum: lead.curriculum as string[] || [],
      annualFeesUsd: lead.annualFeesUsd ? Number(lead.annualFeesUsd) : undefined,
      studentCount: lead.studentCount ? Number(lead.studentCount) : undefined,
      deviceAccess: lead.deviceAccess ? String(lead.deviceAccess) : undefined,
      schoolType: lead.schoolType ? String(lead.schoolType) : undefined,
      researchSummary: lead.researchSummary ? String(lead.researchSummary) : undefined,
      leadScore: lead.leadScore ? Number(lead.leadScore) : undefined,
      status: "new",
    }));

    const BATCH_SIZE = 50;
    const insertedIds: string[] = [];

    for (let i = 0; i < leadsForDb.length; i += BATCH_SIZE) {
      const batch = leadsForDb.slice(i, i + BATCH_SIZE);
      const inserted = await db.insert(leads).values(batch).returning({ id: leads.id });
      insertedIds.push(...inserted.map((r) => r.id));
    }

    const emailHistoryEntries = leadsForDb
      .filter(lead => lead.email && !lead.email.includes("@placeholder.local"))
      .map((lead, index) => ({
        email: lead.email!.toLowerCase(),
        firstName: lead.firstName,
        lastName: lead.lastName,
        fullName: `${lead.firstName} ${lead.lastName}`.trim(),
        jobTitle: lead.jobTitle,
        schoolName: lead.schoolName,
        source: source === "search" ? "search" : "import",
        status: "contacted" as const,
        leadId: insertedIds[index] || null,
        firstContactedAt: new Date(),
        lastContactedAt: new Date(),
      }));

    if (emailHistoryEntries.length > 0) {
      for (let i = 0; i < emailHistoryEntries.length; i += BATCH_SIZE) {
        const batch = emailHistoryEntries.slice(i, i + BATCH_SIZE);
        try {
          await db.insert(emailHistory).values(batch).onConflictDoNothing();
        } catch (e) {
          console.log("[Lead Import] Some email history entries already exist");
        }
      }
    }

    console.log(`[Lead Import] Imported ${insertedIds.length} leads from ${source}`);

    return NextResponse.json({
      success: true,
      imported: insertedIds.length,
      duplicatesRemoved,
      invalidCount: invalid.length,
      source,
      ids: insertedIds,
    });

  } catch (error) {
    console.error("[Lead Import] Error:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Import failed" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    const filename = file.name;
    let content: string | ArrayBuffer;

    if (filename.endsWith(".csv")) {
      content = await file.text();
    } else {
      content = await file.arrayBuffer();
    }

    const parsed = parseCSVContent(content, filename);

    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "File is empty or could not be parsed" },
        { status: 400 }
      );
    }

    const detectedMappings = autoDetectMappings(parsed.headers);

    return NextResponse.json({
      headers: parsed.headers,
      mappings: detectedMappings,
      preview: parsed.rows.slice(0, 5),
      totalRows: parsed.totalRows,
      filename: filename,
    });

  } catch (error) {
    console.error("[Lead Import Preview] Error:", error);

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Preview failed" },
      { status: 500 }
    );
  }
}
