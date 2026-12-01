import { addDays, dateStamp } from "@/lib/dateLinks";

/**
 * Completion for the inline tokens of a task line (`issues.rs`): `!high`
 * from `!h` or `!高`, `@2026-12-02` from `@tom`, `@明天`, `@fri`, `@下周一`,
 * `@+3`, `@12-25`. What the line keeps is always the token the parser reads;
 * the friendly forms only exist while typing. Pure, for tests.
 */
export interface TokenHint {
  /** Offset of the `!` / `@` in the text before the caret. */
  from: number;
  /** What the token becomes on Tab. */
  replacement: string;
  /** Shown faintly after the caret: the rest of the word, then where it lands. */
  ghost: string;
}

const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
const PRIORITY_ALIASES: Record<string, (typeof PRIORITIES)[number]> = {
  紧急: "urgent",
  高: "high",
  中: "medium",
  低: "low",
};

const WEEKDAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WEEKDAYS_ZH = "日一二三四五六";

/** Words that name a day, longest-first within a meaning so prefixes find the full word. */
function dayWords(): [string, (today: Date) => Date][] {
  const inDays = (n: number) => (today: Date) => addDays(today, n);
  // The next such weekday, after today.
  const next = (weekday: number) => (today: Date) => addDays(today, ((weekday - today.getDay() + 6) % 7) + 1);
  // That weekday in next week (weeks start on Monday).
  const nextWeek = (weekday: number) => (today: Date) => {
    const monday = addDays(today, ((1 - today.getDay() + 7) % 7) || 7);
    return addDays(monday, (weekday + 6) % 7);
  };
  const words: [string, (today: Date) => Date][] = [
    ["today", inDays(0)],
    ["tomorrow", inDays(1)],
    ["今天", inDays(0)],
    ["明天", inDays(1)],
    ["后天", inDays(2)],
    ["大后天", inDays(3)],
    ["next week", nextWeek(1)],
    ["下周", nextWeek(1)],
  ];
  WEEKDAYS_EN.forEach((name, day) => {
    words.push([name, next(day)]);
    words.push([`next ${name}`, nextWeek(day)]);
  });
  [...WEEKDAYS_ZH].forEach((name, day) => {
    for (const prefix of ["周", "星期"]) {
      words.push([`${prefix}${name}`, next(day)]);
      words.push([`下${prefix}${name}`, nextWeek(day)]);
    }
  });
  words.push(["周天", next(0)], ["星期天", next(0)], ["下周天", nextWeek(0)]);
  return words;
}

const DAY_WORDS = dayWords();

function priorityHint(partial: string): { replacement: string; ghost: string } | null {
  if (!partial) return null;
  const lower = partial.toLowerCase();
  const word = PRIORITIES.find((p) => p.startsWith(lower));
  if (word) {
    if (word === lower) return null; // already what the parser reads
    return { replacement: `!${word}`, ghost: word.slice(lower.length) };
  }
  const alias = Object.keys(PRIORITY_ALIASES).find((a) => a.startsWith(partial));
  if (alias) return { replacement: `!${PRIORITY_ALIASES[alias]}`, ghost: `${alias.slice(partial.length)} → !${PRIORITY_ALIASES[alias]}` };
  return null;
}

function dateHint(partial: string, today: Date): { replacement: string; ghost: string } | null {
  if (!partial || /^\d{4}-\d{2}-\d{2}$/.test(partial)) return null;
  const lower = partial.toLowerCase();
  const land = (date: Date, rest = "") => {
    const stamp = dateStamp(date);
    return { replacement: `@${stamp}`, ghost: `${rest} → ${stamp}` };
  };
  // +3, 3d, 3天, 2w, 2周
  const offset = /^\+?(\d{1,3})(d|天|w|周)?$/.exec(lower);
  if (offset && (lower.startsWith("+") || offset[2])) {
    const n = Number(offset[1]) * (offset[2] === "w" || offset[2] === "周" ? 7 : 1);
    return land(addDays(today, n));
  }
  // 12-25 or 12/25: this year, or next if it has passed.
  const md = /^(\d{1,2})[-/](\d{1,2})$/.exec(lower);
  if (md) {
    const month = Number(md[1]) - 1;
    const day = Number(md[2]);
    let date = new Date(today.getFullYear(), month, day);
    if (date.getMonth() !== month || date.getDate() !== day) return null;
    if (date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
      date = new Date(today.getFullYear() + 1, month, day);
    }
    return land(date);
  }
  // A Latin prefix needs two letters, so `@m` in "mail @m…" stays quiet.
  if (/^[a-z]$/.test(lower)) return null;
  const hit = DAY_WORDS.find(([word]) => word.startsWith(lower));
  return hit ? land(hit[1](today), hit[0].slice(lower.length)) : null;
}

/**
 * The hint for the token being typed at the end of `before` (the line's text
 * up to the caret), if any. A token starts the line or follows a space.
 */
export function tokenHint(before: string, today = new Date()): TokenHint | null {
  // Dates may hold one space ("next friday", "下周 一" not), so allow "next ".
  const match = /(?:^|\s)([!@])((?:next )?[^\s!@]*)$/iu.exec(before);
  if (!match) return null;
  const [, sigil, partial] = match;
  const from = before.length - partial.length - 1;
  const hint = sigil === "!" ? priorityHint(partial) : dateHint(partial, today);
  return hint ? { from, ...hint } : null;
}
