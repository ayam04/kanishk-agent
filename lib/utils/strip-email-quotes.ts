/**
 * Strip quoted reply chains from email body text.
 *
 * Removes:
 * - Lines starting with > (quoted text from previous emails)
 * - "On [date], [person] wrote:" attribution lines
 * - Excessive blank lines left after stripping
 */
export function stripEmailQuotes(text: string): string {
  if (!text) return text;

  const lines = text.split("\n");
  const cleaned: string[] = [];
  let skipRest = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Stop processing once we hit the quoted section
    if (skipRest) break;

    // Skip lines starting with > (quoted text)
    if (trimmed.startsWith(">")) {
      skipRest = true;
      break;
    }

    // Skip "On [date], [person] wrote:" attribution lines
    // These typically appear right before the quoted block
    if (/^On .+wrote:\s*$/i.test(trimmed)) {
      skipRest = true;
      break;
    }

    // Also catch multi-line attribution like:
    // "On Sat, 7 Feb, 2026, 7:28 pm Ayamullah Khan, <ayam@learno.ai>"
    // followed by "wrote:" on the same or next line
    if (/^On .+<[^>]+>\s*$/.test(trimmed) && i + 1 < lines.length) {
      const nextTrimmed = lines[i + 1].trim();
      if (nextTrimmed === "wrote:" || nextTrimmed.startsWith("> ")) {
        skipRest = true;
        break;
      }
    }

    cleaned.push(line);
  }

  // Trim trailing blank lines
  while (cleaned.length > 0 && cleaned[cleaned.length - 1].trim() === "") {
    cleaned.pop();
  }

  return cleaned.join("\n").trim();
}
