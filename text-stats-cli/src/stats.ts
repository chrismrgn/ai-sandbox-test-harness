export interface TextStats {
  characters: number;
  words: number;
  lines: number;
  sentences: number;
  readingMinutes: number;
  topWords: Array<{ word: string; count: number }>;
}

const WORDS_PER_MINUTE = 230;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "has",
  "have", "in", "is", "it", "its", "of", "on", "or", "that", "the", "this", "to",
  "was", "were", "will", "with",
]);

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

export function analyze(text: string, topN = 5): TextStats {
  const words = tokenize(text);

  const counts = new Map<string, number>();
  for (const word of words) {
    if (STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  const topWords = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topN)
    .map(([word, count]) => ({ word, count }));

  return {
    characters: text.length,
    words: words.length,
    lines: text === "" ? 0 : text.split(/\r?\n/).length,
    sentences: (text.match(/[.!?]+(\s|$)/g) ?? []).length,
    readingMinutes: Math.floor(words.length / WORDS_PER_MINUTE),
    topWords,
  };
}

export function formatStats(stats: TextStats): string {
  const top = stats.topWords.map((t) => `  ${t.word.padEnd(16)} ${t.count}`).join("\n");
  return [
    `characters  ${stats.characters}`,
    `words       ${stats.words}`,
    `lines       ${stats.lines}`,
    `sentences   ${stats.sentences}`,
    `reading     ${stats.readingMinutes} min`,
    "top words",
    top || "  (none)",
  ].join("\n");
}
