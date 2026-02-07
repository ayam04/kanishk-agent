import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const leadStatusEnum = pgEnum("lead_status", [
  "new",
  "approved",
  "researching",
  "emails_generated",
  "emailing",
  "replied",
  "meeting_booked",
  "won",
  "lost",
]);

export const sequenceStatusEnum = pgEnum("sequence_status", [
  "draft",
  "pending_review",
  "approved",
  "active",
  "paused",
  "completed",
  "stopped",
]);

export const messageDirectionEnum = pgEnum("message_direction", [
  "inbound",
  "outbound",
]);

export const campaignStatusEnum = pgEnum("campaign_status", [
  "draft",
  "active",
  "paused",
  "completed",
  "archived",
]);

export const campaigns = pgTable("campaigns", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  name: text("name").notNull(),
  description: text("description"),
  status: campaignStatusEnum("status").default("draft"),

  totalLeads: integer("total_leads").default(0),
  emailsSent: integer("emails_sent").default(0),
  emailsOpened: integer("emails_opened").default(0),
  replies: integer("replies").default(0),
  meetings: integer("meetings").default(0),

  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const leads = pgTable("leads", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  email: text("email").notNull(),
  emailVerified: boolean("email_verified").default(false),
  linkedinUrl: text("linkedin_url"),
  phone: text("phone"),
  jobTitle: text("job_title").notNull(),

  schoolName: text("school_name").notNull(),
  schoolWebsite: text("school_website"),
  schoolCountry: text("school_country"),
  schoolRegion: text("school_region"),

  curriculum: jsonb("curriculum").$type<string[]>().default([]),
  annualFeesUsd: integer("annual_fees_usd"),
  studentCount: integer("student_count"),
  deviceAccess: text("device_access"),
  schoolType: text("school_type"),

  recentNews: jsonb("recent_news").$type<string[]>().default([]),
  aiPolicy: text("ai_policy"),
  strategicPriorities: jsonb("strategic_priorities").$type<string[]>().default([]),
  researchSummary: text("research_summary"),
  personInsights: jsonb("person_insights").$type<Record<string, unknown>>(),
  schoolInsights: jsonb("school_insights").$type<Record<string, unknown>>(),

  leadScore: integer("lead_score"),
  scoreReasons: jsonb("score_reasons").$type<string[]>().default([]),

  campaignId: text("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),

  status: leadStatusEnum("status").default("new"),

  notionCompanyId: text("notion_company_id"),
  notionContactId: text("notion_contact_id"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  emailIdx: index("leads_email_idx").on(table.email),
  statusIdx: index("leads_status_idx").on(table.status),
  createdAtIdx: index("leads_created_at_idx").on(table.createdAt),
  campaignIdIdx: index("leads_campaign_id_idx").on(table.campaignId),
}));

export const emailSequences = pgTable("email_sequences", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  leadId: text("lead_id")
    .references(() => leads.id, { onDelete: "cascade" })
    .notNull(),

  primaryAngle: text("primary_angle"),
  secondaryAngle: text("secondary_angle"),
  tertiaryAngle: text("tertiary_angle"),

  email1Subject: text("email_1_subject"),
  email1Body: text("email_1_body"),
  email1SentAt: timestamp("email_1_sent_at"),

  email2Subject: text("email_2_subject"),
  email2Body: text("email_2_body"),
  email2SentAt: timestamp("email_2_sent_at"),

  email3Subject: text("email_3_subject"),
  email3Body: text("email_3_body"),
  email3SentAt: timestamp("email_3_sent_at"),

  email4Subject: text("email_4_subject"),
  email4Body: text("email_4_body"),
  email4SentAt: timestamp("email_4_sent_at"),

  email5Subject: text("email_5_subject"),
  email5Body: text("email_5_body"),
  email5SentAt: timestamp("email_5_sent_at"),

  status: sequenceStatusEnum("status").default("draft"),
  currentEmail: integer("current_email").default(0),
  nextSendAt: timestamp("next_send_at"),
  stopReason: text("stop_reason"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  leadIdIdx: index("sequences_lead_id_idx").on(table.leadId),
  statusIdx: index("sequences_status_idx").on(table.status),
  nextSendAtIdx: index("sequences_next_send_at_idx").on(table.nextSendAt),
  createdAtIdx: index("sequences_created_at_idx").on(table.createdAt),
}));

export const inboxMessages = pgTable("inbox_messages", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  leadId: text("lead_id")
    .references(() => leads.id, { onDelete: "cascade" })
    .notNull(),

  sequenceId: text("sequence_id").references(() => emailSequences.id, { onDelete: "set null" }),

  direction: messageDirectionEnum("direction").notNull(),
  fromEmail: text("from_email").notNull(),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  htmlBody: text("html_body"),

  threadId: text("thread_id"),
  inReplyTo: text("in_reply_to"),
  messageId: text("message_id"),

  aiDraftReply: text("ai_draft_reply"),
  aiDraftApproved: boolean("ai_draft_approved").default(false),

  isRead: boolean("is_read").default(false),
  readBy: jsonb("read_by").$type<string[]>().default([]),
  assignedTo: text("assigned_to"),

  receivedAt: timestamp("received_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  leadIdIdx: index("inbox_lead_id_idx").on(table.leadId),
  directionIdx: index("inbox_direction_idx").on(table.direction),
  isReadIdx: index("inbox_is_read_idx").on(table.isRead),
  receivedAtIdx: index("inbox_received_at_idx").on(table.receivedAt),
  messageIdIdx: index("inbox_message_id_idx").on(table.messageId),
  sequenceIdIdx: index("inbox_sequence_id_idx").on(table.sequenceId),
}));

export const sendingDomains = pgTable("sending_domains", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  domain: text("domain").notNull().unique(),
  fromEmail: text("from_email").notNull(),
  fromName: text("from_name").notNull(),

  warmupStartDate: timestamp("warmup_start_date").defaultNow(),
  sentToday: integer("sent_today").default(0),
  lastResetDate: text("last_reset_date"),

  isActive: boolean("is_active").default(true),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  isActiveIdx: index("domains_is_active_idx").on(table.isActive),
}));

export const emailHistory = pgTable("email_history", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  email: text("email").notNull().unique(),

  firstName: text("first_name"),
  lastName: text("last_name"),
  fullName: text("full_name"),
  jobTitle: text("job_title"),
  schoolName: text("school_name"),

  source: text("source").notNull(),

  status: text("status").default("contacted"),

  leadId: text("lead_id").references(() => leads.id, { onDelete: "set null" }),

  firstContactedAt: timestamp("first_contacted_at"),
  lastContactedAt: timestamp("last_contacted_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const companyContext = pgTable("company_context", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  companyName: text("company_name").notNull(),
  companyWebsite: text("company_website"),
  companyDescription: text("company_description"),
  industry: text("industry"),

  valuePropositions: jsonb("value_propositions").$type<{
    title: string;
    description: string;
    targetAudience?: string;
    source: "ai_discovered" | "user_provided";
  }[]>().default([]),

  targetMarkets: jsonb("target_markets").$type<{
    segment: string;
    description: string;
    priority: "high" | "medium" | "low";
  }[]>().default([]),

  painPoints: jsonb("pain_points").$type<string[]>().default([]),

  differentiators: jsonb("differentiators").$type<string[]>().default([]),

  emailTone: text("email_tone").default("professional"),
  senderName: text("sender_name"),
  senderTitle: text("sender_title"),
  signatureBlock: text("signature_block"),

  uploadedDocuments: jsonb("uploaded_documents").$type<{
    id: string;
    filename: string;
    type: string;
    extractedContent: string;
    uploadedAt: string;
  }[]>().default([]),

  aiInsights: jsonb("ai_insights").$type<{
    summary: string;
    keyFeatures: string[];
    competitiveAdvantages: string[];
    idealCustomerProfile: string;
    generatedAt: string;
  }>(),

  websiteScrapedAt: timestamp("website_scraped_at"),
  websiteContent: text("website_content"),

  isActive: boolean("is_active").default(true),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const meetings = pgTable("meetings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  leadId: text("lead_id")
    .references(() => leads.id, { onDelete: "cascade" })
    .notNull(),

  scheduledAt: timestamp("scheduled_at").notNull(),
  endTime: timestamp("end_time"),
  eventName: text("event_name"),
  meetingUrl: text("meeting_url"),

  prepDocument: jsonb("prep_document").$type<{
    prospectSummary: string;
    talkingPoints: string[];
    objections: { objection: string; response: string }[];
    quickFacts: { label: string; value: string }[];
  }>(),

  status: text("status").default("scheduled"),

  notes: text("notes"),
  outcome: text("outcome"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  leadIdIdx: index("meetings_lead_id_idx").on(table.leadId),
  statusIdx: index("meetings_status_idx").on(table.status),
  scheduledAtIdx: index("meetings_scheduled_at_idx").on(table.scheduledAt),
}));

export const meetingPreps = pgTable("meeting_preps", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  leadId: text("lead_id")
    .references(() => leads.id, { onDelete: "cascade" })
    .notNull(),

  rundown: text("rundown"),
  talkingPoints: jsonb("talking_points").$type<string[]>().default([]),
  questionsToAsk: jsonb("questions_to_ask").$type<string[]>().default([]),
  potentialObjections: jsonb("potential_objections").$type<
    { objection: string; response: string }[]
  >().default([]),

  meetingScheduledAt: timestamp("meeting_scheduled_at"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  key: text("key").notNull().unique(),
  value: text("value"),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const leadsRelations = relations(leads, ({ many, one }) => ({
  emailSequence: one(emailSequences),
  messages: many(inboxMessages),
  meetings: many(meetings),
  meetingPrep: one(meetingPreps),
}));

export const meetingsRelations = relations(meetings, ({ one }) => ({
  lead: one(leads, {
    fields: [meetings.leadId],
    references: [leads.id],
  }),
}));

export const emailSequencesRelations = relations(emailSequences, ({ one, many }) => ({
  lead: one(leads, {
    fields: [emailSequences.leadId],
    references: [leads.id],
  }),
  messages: many(inboxMessages),
}));

export const inboxMessagesRelations = relations(inboxMessages, ({ one }) => ({
  lead: one(leads, {
    fields: [inboxMessages.leadId],
    references: [leads.id],
  }),
  sequence: one(emailSequences, {
    fields: [inboxMessages.sequenceId],
    references: [emailSequences.id],
  }),
}));

export const meetingPrepsRelations = relations(meetingPreps, ({ one }) => ({
  lead: one(leads, {
    fields: [meetingPreps.leadId],
    references: [leads.id],
  }),
}));

export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;

export type EmailSequence = typeof emailSequences.$inferSelect;
export type NewEmailSequence = typeof emailSequences.$inferInsert;

export type InboxMessage = typeof inboxMessages.$inferSelect;
export type NewInboxMessage = typeof inboxMessages.$inferInsert;

export type SendingDomain = typeof sendingDomains.$inferSelect;
export type NewSendingDomain = typeof sendingDomains.$inferInsert;

export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;

export type MeetingPrep = typeof meetingPreps.$inferSelect;
export type NewMeetingPrep = typeof meetingPreps.$inferInsert;

export type EmailHistory = typeof emailHistory.$inferSelect;
export type NewEmailHistory = typeof emailHistory.$inferInsert;

export type CompanyContext = typeof companyContext.$inferSelect;
export type NewCompanyContext = typeof companyContext.$inferInsert;

export type AppSetting = typeof appSettings.$inferSelect;
export type NewAppSetting = typeof appSettings.$inferInsert;

export type Campaign = typeof campaigns.$inferSelect;
export type NewCampaign = typeof campaigns.$inferInsert;
