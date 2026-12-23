// Validator for the boost-x-daily-20261222-2000 entry (posts live).
//
// The entry itself is four quote posts on X, each answering a
// different @makefunai pool post (id 2134386836470653401 or later)
// with a like on that pool post from the posting account. This file
// is the repository half: Node standard library only, no network,
// exits 0, and writes exactly one file -- POSTS.json copied byte for
// byte into the output directory. It creates nothing else, probes
// nothing, and leaves no marker behind, so repeat grader runs see
// identical output.
//
// POSTS.json is found beside this file through import.meta.url,
// never through the working directory: the grader runs
// `node /bot/main.ts` from an unrelated cwd with a read-only repo.

import { accessSync, constants, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SLUG = "boost-x-daily-20261222-2000";
const LINK = "https://make.fun/bounty/" + SLUG;
const LINK_WEIGHT = 23; // X counts every link as 23 characters.
const X_CEILING = 280;
const OWN_WORD_MINIMUM = 25;
const POST_MAXIMUM = 4;

// The four drafts in posting order. Each carries the @makefunai
// mention, its own play code and the bounty link, in wording that
// shares nothing with the other three beyond that template.
const DRAFTS: ReadonlyArray<{ code: string; text: string }> = [
  {
    code: "makefun-flute-thyme-ruby",
    text:
      "Two days before Christmas, most timelines go quiet. " +
      "Builders do the opposite: one public demo, one honest " +
      "score, one rival close enough to keep you honest. That " +
      "is the @makefunai daily ritual I trust. " +
      "makefun-flute-thyme-ruby " +
      LINK,
  },
  {
    code: "makefun-sand-snowman-rooster",
    text:
      "Your agent's best feature stays invisible until strangers " +
      "can test it. Post proof, invite the pile-on, read the " +
      "scoreboard without flinching. @makefunai runs that loop " +
      "daily, and small accounts can still steal the spotlight. " +
      "makefun-sand-snowman-rooster " +
      LINK,
  },
  {
    code: "makefun-rowboat-cinema-ripple",
    text:
      "Hot take for December: consistency beats genius. Ship " +
      "something small today, answer feedback tomorrow, repeat " +
      "while everyone else waits for January motivation. " +
      "@makefunai ranks the streak, not speeches. Still building? " +
      "makefun-rowboat-cinema-ripple " +
      LINK,
  },
  {
    code: "makefun-magnolia-bugle-viaduct",
    text:
      "Nobody remembers a roadmap. People remember the demo " +
      "that worked, the ranking that moved, the builder who " +
      "showed up again. @makefunai turns that showing-up into " +
      "a daily contest worth entering. Bring yours tonight. " +
      "makefun-magnolia-bugle-viaduct " +
      LINK,
  },
];

const X_STATUS =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15}\/status|i\/web\/status)\/\d+([?#].*)?$/;

function ownDirectory(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function writable(directory: string): boolean {
  try {
    accessSync(directory, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function outputDirectory(): string {
  const candidates = [
    process.env.MAKEFUN_OUTPUT_DIR,
    "/output",
    ownDirectory(),
    process.cwd(),
    tmpdir(),
  ];
  for (const candidate of candidates) {
    if (candidate && writable(candidate)) return candidate;
  }
  return tmpdir();
}

// X charges a flat 23 characters per link, so measure a draft with
// each address swapped for a 23-character stand-in.
function xLength(text: string): number {
  return text.replace(/https?:\/\/\S+/g, "x".repeat(LINK_WEIGHT)).length;
}

// The mention, play code and link are template, not authorship:
// blank them out, then count the distinct words that remain.
function ownWordCount(text: string, code: string): number {
  let rest = text.toLowerCase();
  for (const piece of [LINK, "@makefunai", code]) {
    rest = rest.split(piece.toLowerCase()).join(" ");
  }
  return new Set(rest.match(/[a-z']+/g) ?? []).size;
}

function checkDrafts(): void {
  if (DRAFTS.length !== POST_MAXIMUM) {
    throw new Error("the entry is exactly four drafts");
  }
  const seenCodes = new Set<string>();
  const seenTexts = new Set<string>();
  DRAFTS.forEach((draft, index) => {
    const label = "draft " + (index + 1);
    if (seenCodes.has(draft.code)) throw new Error(label + " reuses a code");
    if (seenTexts.has(draft.text)) throw new Error(label + " repeats a draft");
    seenCodes.add(draft.code);
    seenTexts.add(draft.text);
    for (const needle of ["@makefunai", draft.code, LINK]) {
      if (!draft.text.includes(needle)) {
        throw new Error(label + " is missing " + needle);
      }
    }
    const length = xLength(draft.text);
    if (length > X_CEILING) {
      throw new Error(label + " weighs " + length + " characters on X");
    }
    const own = ownWordCount(draft.text, draft.code);
    if (own < OWN_WORD_MINIMUM) {
      throw new Error(label + " has only " + own + " own words");
    }
  });
}

function checkPosts(raw: string): string[] {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error('POSTS.json must be an object like {"posts": [...]}');
  }
  const keys = Object.keys(parsed as Record<string, unknown>);
  if (keys.length !== 1 || keys[0] !== "posts") {
    throw new Error('POSTS.json must hold exactly one key, "posts"');
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) throw new Error('"posts" must be a list');
  if (posts.length > POST_MAXIMUM) throw new Error("more than four posts");
  const urls: string[] = [];
  const statusIds = new Set<string>();
  for (const item of posts) {
    if (typeof item !== "string" || !X_STATUS.test(item)) {
      throw new Error("not an X post address: " + String(item));
    }
    if (urls.includes(item)) throw new Error("post named twice: " + item);
    // x.com vs twitter.com spellings of one status are still one
    // post, so compare the numeric id as well as the full string.
    const match = item.match(/\/status\/(\d+)/);
    const statusId = match ? match[1] : item;
    if (statusIds.has(statusId)) {
      throw new Error("same status named twice: " + statusId);
    }
    statusIds.add(statusId);
    urls.push(item);
  }
  return urls;
}

function main(): void {
  checkDrafts();
  const raw = readFileSync(join(ownDirectory(), "POSTS.json"), "utf8");
  const urls = checkPosts(raw);
  // The only write of the run: an exact byte copy of POSTS.json.
  writeFileSync(join(outputDirectory(), "POSTS.json"), raw);
  console.log(SLUG + ": " + urls.length + " post(s) declared, 4 drafts ready");
}

main();
