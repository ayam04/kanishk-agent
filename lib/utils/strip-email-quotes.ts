export function stripEmailQuotes(text: string): string {
  if (!text) return text;

  const lines = text.split("\n");
  const cleaned: string[] = [];
  let skipRest = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (skipRest) break;

    if (trimmed.startsWith(">")) {
      skipRest = true;
      break;
    }

    if (/^On .+wrote:\s*$/i.test(trimmed)) {
      skipRest = true;
      break;
    }

    if (/^On .+<[^>]+>\s*$/.test(trimmed) && i + 1 < lines.length) {
      const nextTrimmed = lines[i + 1].trim();
      if (nextTrimmed === "wrote:" || nextTrimmed.startsWith("> ")) {
        skipRest = true;
        break;
      }
    }

    cleaned.push(line);
  }

  while (cleaned.length > 0 && cleaned[cleaned.length - 1].trim() === "") {
    cleaned.pop();
  }

  return cleaned.join("\n").trim();
}
