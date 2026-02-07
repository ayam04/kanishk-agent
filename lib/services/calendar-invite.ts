/**
 * ICS Calendar Invite Generator
 *
 * Generates .ics (iCalendar) files for meeting invitations.
 * When attached to an email sent via SMTP, the recipient's email
 * client shows an Accept/Decline dialog and adds the event to their calendar.
 *
 * No OAuth or external API needed — just SMTP.
 */

export interface MeetingInviteOptions {
  /** Unique meeting ID (used as UID in ICS) */
  meetingId: string;
  /** Meeting title/summary */
  title: string;
  /** Meeting start time */
  startTime: Date;
  /** Meeting duration in minutes */
  durationMinutes: number;
  /** Optional description/agenda */
  description?: string;
  /** Optional meeting URL (Google Meet, Zoom, etc.) */
  meetingUrl?: string;
  /** Organizer name */
  organizerName: string;
  /** Organizer email */
  organizerEmail: string;
  /** Attendee name */
  attendeeName: string;
  /** Attendee email */
  attendeeEmail: string;
}

/**
 * Format a Date to ICS datetime format (YYYYMMDDTHHmmssZ)
 */
function formatICSDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * Escape special characters in ICS text fields
 */
function escapeICSText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Generate a valid ICS (iCalendar) content string for a meeting invitation
 */
export function generateICSContent(options: MeetingInviteOptions): string {
  const {
    meetingId,
    title,
    startTime,
    durationMinutes,
    description,
    meetingUrl,
    organizerName,
    organizerEmail,
    attendeeName,
    attendeeEmail,
  } = options;

  const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);
  const now = new Date();

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Peach AI SDR//Meeting Invite//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${meetingId}@peach-ai-sdr`,
    `DTSTAMP:${formatICSDate(now)}`,
    `DTSTART:${formatICSDate(startTime)}`,
    `DTEND:${formatICSDate(endTime)}`,
    `SUMMARY:${escapeICSText(title)}`,
    `ORGANIZER;CN=${escapeICSText(organizerName)}:mailto:${organizerEmail}`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=${escapeICSText(attendeeName)}:mailto:${attendeeEmail}`,
    `STATUS:CONFIRMED`,
    `SEQUENCE:0`,
  ];

  if (description) {
    lines.push(`DESCRIPTION:${escapeICSText(description)}`);
  }

  if (meetingUrl) {
    lines.push(`LOCATION:${escapeICSText(meetingUrl)}`);
    lines.push(`URL:${meetingUrl}`);
  }

  lines.push("END:VEVENT");
  lines.push("END:VCALENDAR");

  return lines.join("\r\n");
}

/**
 * Create a Nodemailer-compatible attachment object for an ICS calendar invite
 */
export function createMeetingInviteAttachment(options: MeetingInviteOptions): {
  filename: string;
  content: string;
  contentType: string;
} {
  const icsContent = generateICSContent(options);

  return {
    filename: "invite.ics",
    content: icsContent,
    contentType: "text/calendar; method=REQUEST",
  };
}

/**
 * Create the ICS content as an inline calendar alternative
 * (for email clients that support inline calendar rendering)
 */
export function createCalendarAlternative(options: MeetingInviteOptions): {
  contentType: string;
  content: string;
} {
  const icsContent = generateICSContent(options);

  return {
    contentType: "text/calendar; method=REQUEST; charset=UTF-8",
    content: icsContent,
  };
}
