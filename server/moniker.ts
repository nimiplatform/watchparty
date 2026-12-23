import fs from "node:fs";
import path from "node:path";

export interface WordLists {
  readonly adjectives: readonly string[];
  readonly nouns: readonly string[];
  readonly verbs: readonly string[];
}

const FALLBACK_ADJECTIVES = ["bright", "calm", "clever", "golden", "silver", "velvet"];
const FALLBACK_NOUNS = ["cinema", "lantern", "meadow", "otter", "projector", "reel"];
const FALLBACK_VERBS = ["dances", "glows", "plays", "runs", "shines", "watches"];

function readWordFile(wordsDir: string, filename: string, fallback: readonly string[]): string[] {
  try {
    const raw = fs.readFileSync(path.join(wordsDir, filename), "utf8");
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    return lines.length > 0 ? lines : [...fallback];
  } catch {
    return [...fallback];
  }
}

export function loadWordLists(appRoot: string): WordLists {
  const wordsDir = path.join(appRoot, "words");
  return {
    adjectives: readWordFile(wordsDir, "adjectives.txt", FALLBACK_ADJECTIVES),
    nouns: readWordFile(wordsDir, "nouns.txt", FALLBACK_NOUNS),
    verbs: readWordFile(wordsDir, "verbs.txt", FALLBACK_VERBS),
  };
}

function randomElement<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function capFirst(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * Generates an upstream-compatible 3-word WatchParty room slug (`adjective-noun-verb`).
 */
export function makeRoomName(lists: WordLists): string {
  const adjective = randomElement(lists.adjectives);
  const noun = randomElement(lists.nouns);
  const verb = randomElement(lists.verbs);
  return `${adjective}-${noun}-${verb}`;
}

export function makeUserName(lists: WordLists): string {
  return `${capFirst(randomElement(lists.adjectives))} ${capFirst(randomElement(lists.nouns))}`;
}
