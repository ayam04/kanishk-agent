import { Client } from "@notionhq/client";
import { db, leads } from "@/lib/db";
import { eq } from "drizzle-orm";
import { calculateLeadScore, generateScoreReasons } from "./lead-scorer";

const notion = new Client({
  auth: process.env.NOTION_API_KEY,
});

const COMPANY_DB_ID = process.env.NOTION_COMPANY_DB_ID;
const CRM_DB_ID = process.env.NOTION_CRM_DB_ID;
const TASKS_DB_ID = process.env.NOTION_TASKS_DB_ID;

export interface NotionSyncResult {
  success: boolean;
  companyPageId?: string;
  contactPageId?: string;
  taskPageId?: string;
  error?: string;
}

async function findCompany(schoolName: string): Promise<string | null> {
  if (!COMPANY_DB_ID) return null;

  try {
    const response = await notion.databases.query({
      database_id: COMPANY_DB_ID,
      filter: {
        property: "Name",
        title: {
          equals: schoolName,
        },
      },
    });

    if (response.results.length > 0) {
      return response.results[0].id;
    }
    return null;
  } catch (error) {
    console.error("[Notion] Error finding company:", error);
    return null;
  }
}

async function createCompany(lead: {
  schoolName: string;
  schoolWebsite?: string | null;
  schoolCountry?: string | null;
  curriculum?: string[];
  annualFeesUsd?: number | null;
  studentCount?: number | null;
  deviceAccess?: string | null;
}): Promise<string | null> {
  if (!COMPANY_DB_ID) return null;

  try {
    const properties: Record<string, any> = {
      Name: {
        title: [{ text: { content: lead.schoolName } }],
      },
    };

    if (lead.schoolWebsite) {
      properties["Website"] = { url: lead.schoolWebsite };
    }

    if (lead.schoolCountry) {
      properties["Country"] = {
        select: { name: lead.schoolCountry },
      };
    }

    if (lead.curriculum && lead.curriculum.length > 0) {
      properties["Curriculum"] = {
        multi_select: lead.curriculum.map((c) => ({ name: c })),
      };
    }

    if (lead.annualFeesUsd) {
      properties["Fees"] = { number: lead.annualFeesUsd };
    }

    if (lead.studentCount) {
      properties["Student Count"] = { number: lead.studentCount };
    }

    if (lead.deviceAccess) {
      properties["Device Access"] = {
        select: { name: lead.deviceAccess },
      };
    }

    const response = await notion.pages.create({
      parent: { database_id: COMPANY_DB_ID },
      properties,
    });

    return response.id;
  } catch (error) {
    console.error("[Notion] Error creating company:", error);
    return null;
  }
}

async function createContact(
  lead: {
    firstName: string;
    lastName: string;
    email: string;
    jobTitle: string;
  },
  companyPageId: string,
  leadScore: number,
  scoreReasons: string[]
): Promise<string | null> {
  if (!CRM_DB_ID) return null;

  try {
    const properties: Record<string, any> = {
      "Contact Name": {
        title: [{ text: { content: `${lead.firstName} ${lead.lastName}` } }],
      },
      Email: {
        email: lead.email,
      },
      Role: {
        select: { name: lead.jobTitle },
      },
      Company: {
        relation: [{ id: companyPageId }],
      },
      "Lead Score": {
        number: leadScore,
      },
      "Why Good Fit": {
        rich_text: [
          {
            text: {
              content: scoreReasons.map((r) => `• ${r}`).join("\n"),
            },
          },
        ],
      },
      Status: {
        select: { name: "Replied" },
      },
      Source: {
        select: { name: "Outbound" },
      },
    };

    const response = await notion.pages.create({
      parent: { database_id: CRM_DB_ID },
      properties,
    });

    return response.id;
  } catch (error) {
    console.error("[Notion] Error creating contact:", error);
    return null;
  }
}

async function createTask(
  contactPageId: string,
  leadName: string
): Promise<string | null> {
  if (!TASKS_DB_ID) return null;

  try {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 3);

    const properties: Record<string, any> = {
      Task: {
        title: [{ text: { content: `Follow up with ${leadName}` } }],
      },
      Contact: {
        relation: [{ id: contactPageId }],
      },
      "Due Date": {
        date: { start: dueDate.toISOString().split("T")[0] },
      },
      Channel: {
        select: { name: "Email" },
      },
      Notes: {
        rich_text: [
          {
            text: {
              content: "Lead replied to outreach. Review conversation and follow up.",
            },
          },
        ],
      },
      Status: {
        select: { name: "To Do" },
      },
    };

    const response = await notion.pages.create({
      parent: { database_id: TASKS_DB_ID },
      properties,
    });

    return response.id;
  } catch (error) {
    console.error("[Notion] Error creating task:", error);
    return null;
  }
}

export async function syncLeadToNotion(leadId: string): Promise<NotionSyncResult> {
  if (!process.env.NOTION_API_KEY || !COMPANY_DB_ID || !CRM_DB_ID) {
    return {
      success: false,
      error: "Notion not configured. Set NOTION_API_KEY and database IDs.",
    };
  }

  try {
    const [lead] = await db.select().from(leads).where(eq(leads.id, leadId));

    if (!lead) {
      return { success: false, error: "Lead not found" };
    }

    console.log(`[Notion] Syncing lead: ${lead.firstName} ${lead.lastName}`);

    const leadScore = calculateLeadScore(lead);
    const scoreReasons = generateScoreReasons(lead, leadScore);

    let companyPageId = await findCompany(lead.schoolName);

    if (!companyPageId) {
      companyPageId = await createCompany({
        schoolName: lead.schoolName,
        schoolWebsite: lead.schoolWebsite,
        schoolCountry: lead.schoolCountry,
        curriculum: lead.curriculum as string[],
        annualFeesUsd: lead.annualFeesUsd,
        studentCount: lead.studentCount,
        deviceAccess: lead.deviceAccess,
      });
    }

    if (!companyPageId) {
      return { success: false, error: "Failed to create/find company" };
    }

    const contactPageId = await createContact(
      {
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        jobTitle: lead.jobTitle,
      },
      companyPageId,
      leadScore,
      scoreReasons
    );

    if (!contactPageId) {
      return {
        success: false,
        companyPageId,
        error: "Failed to create contact",
      };
    }

    let taskPageId: string | null = null;
    if (TASKS_DB_ID) {
      taskPageId = await createTask(
        contactPageId,
        `${lead.firstName} ${lead.lastName}`
      );
    }

    await db
      .update(leads)
      .set({
        notionCompanyId: companyPageId,
        notionContactId: contactPageId,
        leadScore,
        scoreReasons,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, leadId));

    console.log(
      `[Notion] Synced lead ${leadId} -> Company: ${companyPageId}, Contact: ${contactPageId}`
    );

    return {
      success: true,
      companyPageId,
      contactPageId,
      taskPageId: taskPageId || undefined,
    };
  } catch (error) {
    console.error("[Notion] Sync error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Sync failed",
    };
  }
}

export async function testNotionConnection(): Promise<{
  connected: boolean;
  databases: { company: boolean; crm: boolean; tasks: boolean };
  error?: string;
}> {
  const result = {
    connected: false,
    databases: { company: false, crm: false, tasks: false },
  };

  if (!process.env.NOTION_API_KEY) {
    return { ...result, error: "NOTION_API_KEY not set" };
  }

  try {
    await notion.users.me({});
    result.connected = true;

    if (COMPANY_DB_ID) {
      try {
        await notion.databases.retrieve({ database_id: COMPANY_DB_ID });
        result.databases.company = true;
      } catch {
      }
    }

    if (CRM_DB_ID) {
      try {
        await notion.databases.retrieve({ database_id: CRM_DB_ID });
        result.databases.crm = true;
      } catch {
      }
    }

    if (TASKS_DB_ID) {
      try {
        await notion.databases.retrieve({ database_id: TASKS_DB_ID });
        result.databases.tasks = true;
      } catch {
      }
    }

    return result;
  } catch (error) {
    return {
      ...result,
      error: error instanceof Error ? error.message : "Connection failed",
    };
  }
}
