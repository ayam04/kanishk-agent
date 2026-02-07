/**
 * Meeting Prep Generator
 *
 * Creates preparation documents for scheduled calls including:
 * - Prospect background summary
 * - Key talking points
 * - Potential objections and responses
 */

import { generateText } from "ai";
import { getModel } from "@/lib/ai/provider";
import { getActiveCompanyContext } from "@/lib/prompts/get-prompts";

export interface MeetingPrepInput {
  // Prospect info
  firstName: string;
  lastName: string;
  jobTitle: string;
  email: string;

  // School info
  schoolName: string;
  schoolWebsite?: string | null;
  schoolCountry?: string | null;
  curriculum?: string[] | null;
  annualFeesUsd?: number | null;
  studentCount?: number | null;
  deviceAccess?: string | null;

  // Context
  researchSummary?: string | null;
  conversationHistory?: string; // Email thread
  leadScore?: number | null;
  scoreReasons?: string[] | null;
}

export interface MeetingPrep {
  // 2-paragraph rundown
  prospectSummary: string;

  // 5 talking points
  talkingPoints: string[];

  // 3 objections with responses
  objections: {
    objection: string;
    response: string;
  }[];

  // Quick facts for reference
  quickFacts: {
    label: string;
    value: string;
  }[];
}

async function buildMeetingPrepPrompt(): Promise<string> {
  const company = await getActiveCompanyContext();
  const companyName = company?.companyName || "your company";
  const companyDesc = company?.companyDescription || "your product";

  return `You are preparing a sales rep for a discovery call with a prospect about ${companyName} (${companyDesc}).

Based on the prospect information below, create a meeting prep document.

<prospect_info>
Name: {firstName} {lastName}
Role: {jobTitle}
Email: {email}

School: {schoolName}
{schoolWebsite ? "Website: " + schoolWebsite : ""}
{schoolCountry ? "Country: " + schoolCountry : ""}
{curriculum ? "Curriculum: " + curriculum.join(", ") : ""}
{annualFeesUsd ? "Annual Fees: $" + annualFeesUsd : ""}
{studentCount ? "Students: " + studentCount : ""}
{deviceAccess ? "Device Access: " + deviceAccess : ""}

{researchSummary ? "Research Notes:\\n" + researchSummary : ""}
{scoreReasons ? "Why They're a Good Fit:\\n" + scoreReasons.map(r => "• " + r).join("\\n") : ""}

{conversationHistory ? "Email Conversation:\\n" + conversationHistory : ""}
</prospect_info>

Create:

1. **PROSPECT SUMMARY** (exactly 2 paragraphs)
   - First paragraph: Who they are, their school, and their likely priorities
   - Second paragraph: Why they might be interested in ${companyName} based on their context

2. **TALKING POINTS** (exactly 5 points)
   - Specific, actionable conversation starters
   - Reference their actual situation (not generic)
   - Focus on discovery questions and value alignment

3. **OBJECTIONS** (exactly 3)
   - Common objections this prospect might raise based on their profile
   - Each with a brief, effective response

4. **QUICK FACTS** (4-6 facts)
   - Key reference points to have on hand during the call

Format your response as JSON:
{
  "prospectSummary": "First paragraph...\\n\\nSecond paragraph...",
  "talkingPoints": ["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"],
  "objections": [
    {"objection": "...", "response": "..."},
    {"objection": "...", "response": "..."},
    {"objection": "...", "response": "..."}
  ],
  "quickFacts": [
    {"label": "...", "value": "..."},
    {"label": "...", "value": "..."}
  ]
}`;
}

/**
 * Generate meeting preparation document
 */
export async function generateMeetingPrep(
  input: MeetingPrepInput
): Promise<MeetingPrep> {
  const company = await getActiveCompanyContext();

  // Build the prompt with actual values
  let prompt = await buildMeetingPrepPrompt();

  // Replace placeholders
  prompt = prompt.replace("{firstName}", input.firstName);
  prompt = prompt.replace("{lastName}", input.lastName);
  prompt = prompt.replace("{jobTitle}", input.jobTitle);
  prompt = prompt.replace("{email}", input.email);
  prompt = prompt.replace("{schoolName}", input.schoolName);

  // Handle optional fields
  prompt = prompt.replace(
    '{schoolWebsite ? "Website: " + schoolWebsite : ""}',
    input.schoolWebsite ? `Website: ${input.schoolWebsite}` : ""
  );
  prompt = prompt.replace(
    '{schoolCountry ? "Country: " + schoolCountry : ""}',
    input.schoolCountry ? `Country: ${input.schoolCountry}` : ""
  );
  prompt = prompt.replace(
    '{curriculum ? "Curriculum: " + curriculum.join(", ") : ""}',
    input.curriculum && input.curriculum.length > 0
      ? `Curriculum: ${input.curriculum.join(", ")}`
      : ""
  );
  prompt = prompt.replace(
    '{annualFeesUsd ? "Annual Fees: $" + annualFeesUsd : ""}',
    input.annualFeesUsd ? `Annual Fees: $${input.annualFeesUsd}` : ""
  );
  prompt = prompt.replace(
    '{studentCount ? "Students: " + studentCount : ""}',
    input.studentCount ? `Students: ${input.studentCount}` : ""
  );
  prompt = prompt.replace(
    '{deviceAccess ? "Device Access: " + deviceAccess : ""}',
    input.deviceAccess ? `Device Access: ${input.deviceAccess}` : ""
  );
  prompt = prompt.replace(
    '{researchSummary ? "Research Notes:\\n" + researchSummary : ""}',
    input.researchSummary ? `Research Notes:\n${input.researchSummary}` : ""
  );
  prompt = prompt.replace(
    '{scoreReasons ? "Why They\'re a Good Fit:\\n" + scoreReasons.map(r => "• " + r).join("\\n") : ""}',
    input.scoreReasons && input.scoreReasons.length > 0
      ? `Why They're a Good Fit:\n${input.scoreReasons.map((r) => `• ${r}`).join("\n")}`
      : ""
  );
  prompt = prompt.replace(
    '{conversationHistory ? "Email Conversation:\\n" + conversationHistory : ""}',
    input.conversationHistory
      ? `Email Conversation:\n${input.conversationHistory}`
      : ""
  );

  try {
    const { text } = await generateText({
      model: getModel(),
      prompt,
    });

    // Parse JSON response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Failed to parse meeting prep response");
    }

    const prep = JSON.parse(jsonMatch[0]) as MeetingPrep;

    // Validate structure
    if (
      !prep.prospectSummary ||
      !Array.isArray(prep.talkingPoints) ||
      !Array.isArray(prep.objections) ||
      !Array.isArray(prep.quickFacts)
    ) {
      throw new Error("Invalid meeting prep structure");
    }

    return prep;
  } catch (error) {
    console.error("[MeetingPrep] Generation error:", error);

    // Return a basic fallback
    return {
      prospectSummary: `${input.firstName} ${input.lastName} is a ${input.jobTitle} at ${input.schoolName}. They have shown interest in learning more about ${company?.companyName || "your product"}.\n\nBased on their role and school profile, they likely have influence over technology adoption decisions and may be evaluating solutions for their institution.`,
      talkingPoints: [
        `Ask about their current approach to ${input.curriculum?.[0] || "curriculum"} delivery`,
        "Explore their biggest challenges with student engagement",
        "Understand their decision-making process for new technology",
        "Discuss their timeline and any upcoming initiatives",
        "Learn about their experience with AI-powered tools",
      ],
      objections: [
        {
          objection: "We don't have budget for new tools right now",
          response:
            "I understand budget cycles can be tight. Many schools start with a pilot program in one department to demonstrate ROI before broader rollout. Would that approach work for you?",
        },
        {
          objection: "Our teachers aren't comfortable with AI technology",
          response:
            "That's a common concern. Our solution is designed to support your team, not replace them. We provide full training and ongoing support. Would it help to speak with a teacher who's been using it?",
        },
        {
          objection: "We've tried similar tools before and they didn't work",
          response:
            "I'd love to understand what didn't work about those tools. Our approach is quite different - we focus on [specific differentiator]. What would success look like for you this time?",
        },
      ],
      quickFacts: [
        { label: "Name", value: `${input.firstName} ${input.lastName}` },
        { label: "Role", value: input.jobTitle },
        { label: "School", value: input.schoolName },
        { label: "Country", value: input.schoolCountry || "Unknown" },
      ],
    };
  }
}

/**
 * Format meeting prep as markdown for display
 */
export function formatMeetingPrepAsMarkdown(prep: MeetingPrep): string {
  let md = "## Meeting Preparation\n\n";

  md += "### Prospect Background\n\n";
  md += prep.prospectSummary + "\n\n";

  md += "### Talking Points\n\n";
  prep.talkingPoints.forEach((point, i) => {
    md += `${i + 1}. ${point}\n`;
  });
  md += "\n";

  md += "### Potential Objections\n\n";
  prep.objections.forEach((obj, i) => {
    md += `**${i + 1}. "${obj.objection}"**\n`;
    md += `> ${obj.response}\n\n`;
  });

  md += "### Quick Reference\n\n";
  md += "| | |\n|---|---|\n";
  prep.quickFacts.forEach((fact) => {
    md += `| ${fact.label} | ${fact.value} |\n`;
  });

  return md;
}
