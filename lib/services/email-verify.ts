import dns from "dns";
import { promisify } from "util";

const resolveMx = promisify(dns.resolveMx);

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "10minutemail.com",
  "throwaway.email",
  "temp-mail.org",
  "fakeinbox.com",
  "getnada.com",
  "mailcatch.com",
  "maildrop.cc",
  "discard.email",
  "sharklasers.com",
  "trashmail.com",
  "yopmail.com",
  "getairmail.com",
  "mohmal.com",
  "tempail.com",
  "burnermail.io",
  "33mail.com",
  "spam4.me",
  "mailnesia.com",
  "mintemail.com",
  "mt2009.com",
  "mytemp.email",
  "throwawaymail.com",
  "wegwerfmail.de",
  "emailondeck.com",
  "mailsac.com",
  "harakirimail.com",
  "tempr.email",
  "dispostable.com",
]);

const DOMAIN_TYPOS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotnail.com": "hotmail.com",
  "outloo.com": "outlook.com",
  "outlok.com": "outlook.com",
  "yahooo.com": "yahoo.com",
  "yaho.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
};

export interface EmailVerificationResult {
  email: string;
  isValid: boolean;
  reason: string;
  details: {
    syntaxValid: boolean;
    mxRecordExists: boolean;
    isDisposable: boolean;
    suggestedCorrection?: string;
  };
}

function validateSyntax(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return emailRegex.test(email);
}

function getDomain(email: string): string {
  return email.split("@")[1]?.toLowerCase() || "";
}

async function checkMxRecord(domain: string): Promise<boolean> {
  try {
    const records = await resolveMx(domain);
    return records && records.length > 0;
  } catch (error) {
    return false;
  }
}

function isDisposableEmail(domain: string): boolean {
  return DISPOSABLE_DOMAINS.has(domain.toLowerCase());
}

function checkForTypos(email: string): string | undefined {
  const domain = getDomain(email);
  const correction = DOMAIN_TYPOS[domain];
  if (correction) {
    return email.replace(domain, correction);
  }
  return undefined;
}

export async function verifyEmail(email: string): Promise<EmailVerificationResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const domain = getDomain(normalizedEmail);

  const result: EmailVerificationResult = {
    email: normalizedEmail,
    isValid: false,
    reason: "",
    details: {
      syntaxValid: false,
      mxRecordExists: false,
      isDisposable: false,
    },
  };

  if (!validateSyntax(normalizedEmail)) {
    result.reason = "Invalid email format";
    return result;
  }
  result.details.syntaxValid = true;

  const suggestedCorrection = checkForTypos(normalizedEmail);
  if (suggestedCorrection) {
    result.details.suggestedCorrection = suggestedCorrection;
  }

  if (isDisposableEmail(domain)) {
    result.details.isDisposable = true;
    result.reason = "Disposable email address";
    return result;
  }

  try {
    const hasMx = await checkMxRecord(domain);
    result.details.mxRecordExists = hasMx;

    if (!hasMx) {
      result.reason = "Domain does not accept emails (no MX records)";
      return result;
    }
  } catch (error) {
    result.reason = "Could not verify domain";
    return result;
  }

  result.isValid = true;
  result.reason = "Email appears valid";

  return result;
}

export async function verifyEmails(
  emails: string[],
  onProgress?: (completed: number, total: number) => void
): Promise<EmailVerificationResult[]> {
  const results: EmailVerificationResult[] = [];
  const BATCH_SIZE = 10;
  const DELAY_BETWEEN_BATCHES = 500;

  for (let i = 0; i < emails.length; i += BATCH_SIZE) {
    const batch = emails.slice(i, i + BATCH_SIZE);

    const batchResults = await Promise.all(
      batch.map((email) => verifyEmail(email))
    );

    results.push(...batchResults);

    if (onProgress) {
      onProgress(results.length, emails.length);
    }

    if (i + BATCH_SIZE < emails.length) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  return results;
}

export function quickValidateEmail(email: string): {
  isValid: boolean;
  reason?: string;
  suggestion?: string;
} {
  const normalizedEmail = email.trim().toLowerCase();

  if (!validateSyntax(normalizedEmail)) {
    return { isValid: false, reason: "Invalid format" };
  }

  const domain = getDomain(normalizedEmail);

  if (isDisposableEmail(domain)) {
    return { isValid: false, reason: "Disposable email" };
  }

  const suggestion = checkForTypos(normalizedEmail);
  if (suggestion) {
    return { isValid: true, suggestion };
  }

  return { isValid: true };
}

export function getVerificationStats(results: EmailVerificationResult[]): {
  total: number;
  valid: number;
  invalid: number;
  disposable: number;
  noMxRecord: number;
  syntaxErrors: number;
} {
  return {
    total: results.length,
    valid: results.filter((r) => r.isValid).length,
    invalid: results.filter((r) => !r.isValid).length,
    disposable: results.filter((r) => r.details.isDisposable).length,
    noMxRecord: results.filter((r) => !r.details.mxRecordExists && r.details.syntaxValid).length,
    syntaxErrors: results.filter((r) => !r.details.syntaxValid).length,
  };
}
