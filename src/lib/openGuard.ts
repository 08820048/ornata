import { ipc } from "@/lib/ipc";

/**
 * Crash guard for opening notes (`open_guard.rs`). While a note is being
 * read and put into the editor it is listed in a file in the app config dir;
 * it comes off once the editor has painted it. A list found at launch means
 * the app went down while opening those notes, and the session restore
 * leaves them closed instead of crashing on them again.
 *
 * Entries are `<vault root>\n<noteKey>`, so another vault's notes are kept
 * for when that vault is opened.
 */

/** How long after the first paint a note still counts as opening. */
const SETTLE_MS = 400;

/** Entry → how many panes are opening it (a note can be open in two). */
const opening = new Map<string, number>();
let crashed: Promise<Set<string>> | null = null;

const entry = (root: string, key: string) => `${root}\n${key}`;

function sync(): Promise<void> {
  return ipc.setOpeningNotes([...opening.keys()]).catch(() => undefined);
}

export interface OpeningMark {
  /** Resolves once the mark is on disk; never rejects. */
  ready: Promise<void>;
  /** The note is in the editor: clear the mark after it has painted. */
  settle(): void;
  /** Loading was abandoned (another note, unmount): clear the mark now. */
  drop(): void;
}

export function markOpening(root: string, key: string): OpeningMark {
  const id = entry(root, key);
  opening.set(id, (opening.get(id) ?? 0) + 1);
  const ready = sync();
  let done = false;
  const clear = () => {
    if (done) return;
    done = true;
    const left = (opening.get(id) ?? 1) - 1;
    if (left > 0) {
      opening.set(id, left);
    } else {
      opening.delete(id);
      void sync();
    }
  };
  return {
    ready,
    settle() {
      requestAnimationFrame(() => window.setTimeout(clear, SETTLE_MS));
    },
    drop: clear,
  };
}

/** Notes of `root` (by `noteKey`) that were opening when the last run went down. */
export async function crashedNotes(root: string): Promise<Set<string>> {
  crashed ??= ipc
    .takeCrashedNotes()
    .then((list) => new Set(list))
    .catch(() => new Set<string>());
  const all = await crashed;
  const prefix = `${root}\n`;
  const keys = new Set<string>();
  for (const id of all) {
    if (id.startsWith(prefix)) {
      keys.add(id.slice(prefix.length));
      all.delete(id); // reported once
    }
  }
  return keys;
}
