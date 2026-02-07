CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'active', 'paused', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'approved', 'researching', 'emails_generated', 'emailing', 'replied', 'meeting_booked', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."message_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."sequence_status" AS ENUM('draft', 'pending_review', 'approved', 'active', 'paused', 'completed', 'stopped');--> statement-breakpoint
CREATE TABLE "app_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "app_settings_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" "campaign_status" DEFAULT 'draft',
	"total_leads" integer DEFAULT 0,
	"emails_sent" integer DEFAULT 0,
	"emails_opened" integer DEFAULT 0,
	"replies" integer DEFAULT 0,
	"meetings" integer DEFAULT 0,
	"started_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "company_context" (
	"id" text PRIMARY KEY NOT NULL,
	"company_name" text NOT NULL,
	"company_website" text,
	"company_description" text,
	"industry" text,
	"value_propositions" jsonb DEFAULT '[]'::jsonb,
	"target_markets" jsonb DEFAULT '[]'::jsonb,
	"pain_points" jsonb DEFAULT '[]'::jsonb,
	"differentiators" jsonb DEFAULT '[]'::jsonb,
	"email_tone" text DEFAULT 'professional',
	"sender_name" text,
	"sender_title" text,
	"signature_block" text,
	"uploaded_documents" jsonb DEFAULT '[]'::jsonb,
	"ai_insights" jsonb,
	"website_scraped_at" timestamp,
	"website_content" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_history" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"full_name" text,
	"job_title" text,
	"school_name" text,
	"source" text NOT NULL,
	"status" text DEFAULT 'contacted',
	"lead_id" text,
	"first_contacted_at" timestamp,
	"last_contacted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "email_history_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "email_sequences" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"primary_angle" text,
	"secondary_angle" text,
	"tertiary_angle" text,
	"email_1_subject" text,
	"email_1_body" text,
	"email_1_sent_at" timestamp,
	"email_2_subject" text,
	"email_2_body" text,
	"email_2_sent_at" timestamp,
	"email_3_subject" text,
	"email_3_body" text,
	"email_3_sent_at" timestamp,
	"email_4_subject" text,
	"email_4_body" text,
	"email_4_sent_at" timestamp,
	"email_5_subject" text,
	"email_5_body" text,
	"email_5_sent_at" timestamp,
	"status" "sequence_status" DEFAULT 'draft',
	"current_email" integer DEFAULT 1,
	"next_send_at" timestamp,
	"stop_reason" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "inbox_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"sequence_id" text,
	"direction" "message_direction" NOT NULL,
	"from_email" text NOT NULL,
	"to_email" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"html_body" text,
	"thread_id" text,
	"in_reply_to" text,
	"message_id" text,
	"ai_draft_reply" text,
	"ai_draft_approved" boolean DEFAULT false,
	"is_read" boolean DEFAULT false,
	"read_by" jsonb DEFAULT '[]'::jsonb,
	"assigned_to" text,
	"received_at" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false,
	"linkedin_url" text,
	"phone" text,
	"job_title" text NOT NULL,
	"school_name" text NOT NULL,
	"school_website" text,
	"school_country" text,
	"school_region" text,
	"curriculum" jsonb DEFAULT '[]'::jsonb,
	"annual_fees_usd" integer,
	"student_count" integer,
	"device_access" text,
	"school_type" text,
	"recent_news" jsonb DEFAULT '[]'::jsonb,
	"ai_policy" text,
	"strategic_priorities" jsonb DEFAULT '[]'::jsonb,
	"research_summary" text,
	"person_insights" jsonb,
	"school_insights" jsonb,
	"lead_score" integer,
	"score_reasons" jsonb DEFAULT '[]'::jsonb,
	"campaign_id" text,
	"status" "lead_status" DEFAULT 'new',
	"notion_company_id" text,
	"notion_contact_id" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "meeting_preps" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"rundown" text,
	"talking_points" jsonb DEFAULT '[]'::jsonb,
	"questions_to_ask" jsonb DEFAULT '[]'::jsonb,
	"potential_objections" jsonb DEFAULT '[]'::jsonb,
	"meeting_scheduled_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" text NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"end_time" timestamp,
	"event_name" text,
	"meeting_url" text,
	"prep_document" jsonb,
	"status" text DEFAULT 'scheduled',
	"notes" text,
	"outcome" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "sending_domains" (
	"id" text PRIMARY KEY NOT NULL,
	"domain" text NOT NULL,
	"from_email" text NOT NULL,
	"from_name" text NOT NULL,
	"warmup_start_date" timestamp DEFAULT now(),
	"sent_today" integer DEFAULT 0,
	"last_reset_date" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "sending_domains_domain_unique" UNIQUE("domain")
);
--> statement-breakpoint
ALTER TABLE "email_history" ADD CONSTRAINT "email_history_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_sequences" ADD CONSTRAINT "email_sequences_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_sequence_id_email_sequences_id_fk" FOREIGN KEY ("sequence_id") REFERENCES "public"."email_sequences"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_preps" ADD CONSTRAINT "meeting_preps_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;