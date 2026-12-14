/**
 * Cleans AI-generated Markdown text before passing it to Web Speech Synthesis (TTS)
 * so the voice never reads aloud emojis, decorative icons, horizontal divider lines,
 * table borders, or raw Markdown syntax.
 */
export function sanitizeTextForSpeech(rawText: string): string {
  if (!rawText || typeof rawText !== "string") return "";

  let text = rawText;

  // 1. Remove images ![alt](url) completely and convert Markdown links [label](url) -> label
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");

  // 2. Remove bare URLs so TTS does not spell out https://...
  text = text.replace(/https?:\/\/\S+/gi, " ");

  // 3. Remove fenced code block markers (```python, ```) while keeping readable lines
  text = text.replace(/```[a-zA-Z0-9_-]*\s*/g, " ");
  text = text.replace(/```/g, " ");

  // 4. Remove HTML tags
  text = text.replace(/<\/?[a-z][^>]*>/gi, " ");

  // 5. Remove whole horizontal divider / rule / table-separator lines
  //    Examples: ---, ----, ___, ***, ===, ~~~, ───, ━━━, |---|---|, | :---: | ---: |
  text = text
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      // Pure separator / divider / table border line
      if (/^[\s\-_=*~─━═•·|:+]+$/.test(trimmed)) return false;
      return true;
    })
    .map((line) => {
      // Strip leading Markdown heading hashes (#, ##, ###), blockquotes (>), and bullet prefixes (-, *, +)
      return line
        .replace(/^\s*#{1,6}\s+/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/^\s*[-*+•●○◦▪▫➤➢➣▸▹►▻]\s+/, "")
        .trim();
    })
    .join("\n");

  // 6. Strip inline horizontal/repeated divider sequences & table pipe separators
  text = text.replace(/[-_=~─━═•·]{2,}/g, " ");
  text = text.replace(/\|+/g, ", ");

  // 7. Strip ALL emojis, pictographs, regional flags, keycap combiners, ZWJ, variation selectors,
  //    dingbats, arrows, box-drawing characters, and decorative geometric symbols
  text = text.replace(/\p{Extended_Pictographic}/gu, "");
  text = text.replace(/\p{Emoji_Presentation}/gu, "");
  text = text.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, ""); // Country flags
  text = text.replace(/\u200D|\uFE0E|\uFE0F|\u20E3/g, ""); // ZWJ, variation selectors, keycap combining mark
  text = text.replace(
    /[\u2190-\u21FF\u2300-\u23FF\u2500-\u27BF\u2B00-\u2BFF]/g,
    ""
  ); // Arrows, misc technical, box drawing, geometric shapes, dingbats
  text = text.replace(/[•●○◦▪▫◆◇★☆➤➢➣▸▹►▻✓✔✕✖✗✘]/g, "");

  // 8. Strip remaining Markdown formatting characters & LaTeX wrappers
  text = text.replace(/\$\$/g, " ");
  text = text.replace(/\$/g, "");
  text = text.replace(/[*_`~\\]/g, "");
  text = text.replace(/[[\]{}<>]/g, " ");

  // 9. Turn paragraph/line breaks into clean natural spoken pauses without double punctuation
  text = text.replace(/\n{2,}/g, ". ");
  text = text.replace(/\n/g, ". ");

  // 10. Clean up stray repeated punctuation & whitespace
  text = text
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/([.!?])\s*[.,;:]+\s*/g, "$1 ")
    .replace(/\s+([.!?,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^[.,;:\s-]+/, "")
    .trim();

  return text;
}
