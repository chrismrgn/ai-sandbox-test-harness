import { describe, expect, it } from "vitest";
import { analyze, formatStats, tokenize } from "../src/stats.ts";

describe("tokenize", () => {
  it("lowercases and splits on non-word characters", () => {
    expect(tokenize("Hello, world! It's 2026.")).toEqual(["hello", "world", "it's", "2026"]);
  });

  it("handles accented letters", () => {
    expect(tokenize("Café déjà vu")).toEqual(["café", "déjà", "vu"]);
  });
});

describe("analyze", () => {
  const sample = "The fox jumps. The fox runs!\nA dog sleeps?";

  it("counts words, lines and sentences", () => {
    const stats = analyze(sample);
    expect(stats.words).toBe(9);
    expect(stats.lines).toBe(2);
    expect(stats.sentences).toBe(3);
  });

  it("ranks top words and skips stop words", () => {
    const stats = analyze(sample, 2);
    expect(stats.topWords).toEqual([
      { word: "fox", count: 2 },
      { word: "dog", count: 1 },
    ]);
  });

  it("returns zeros for empty input", () => {
    const stats = analyze("");
    expect(stats).toMatchObject({ characters: 0, words: 0, lines: 0, sentences: 0 });
  });
});

describe("formatStats", () => {
  it("renders a readable summary", () => {
    const out = formatStats(analyze("alpha beta alpha"));
    expect(out).toContain("words       3");
    expect(out).toContain("alpha");
  });
});
