import { IconExternalLink, IconX } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { glide, MOTION, settle } from "@/lib/ease";
import { IpcError, ipc } from "@/lib/ipc";
import type { IssueContext } from "@/lib/types";
import { notifyNotesChanged } from "@/lib/vaultEvents";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";

export interface PeekTarget {
  rel: string;
  line: number;
}

/** Wait after the last keystroke before writing. */
const SAVE_MS = 600;

/**
 * The side panel of the projects tab: the section around a task
 * (`issue_context.rs`) as Markdown, edited in place. Saves after a pause,
 * on blur, on ⌘S and before it shows another task, over exactly the lines it
 * read and only if the note is still as it read it (rev); otherwise it says
 * so and offers to reload instead of overwriting.
 */
export function IssuePeek({
  target,
  onClose,
  onOpen,
}: {
  target: PeekTarget;
  onClose: () => void;
  /** Open the note itself at the task. */
  onOpen: () => void;
}) {
  const t = useT();
  const reduce = useReducedMotion();
  const [ctx, setCtx] = useState<IssueContext | null>(null);
  const [text, setText] = useState("");
  const [conflict, setConflict] = useState(false);
  const [failed, setFailed] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  // What is on disk for this range, and what is waiting to go there.
  const saved = useRef<{ rel: string; ctx: IssueContext } | null>(null);
  const pending = useRef<string | null>(null);
  const timer = useRef<number | null>(null);

  const flush = useCallback(async () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const content = pending.current;
    const base = saved.current;
    if (content === null || !base) return;
    pending.current = null;
    try {
      const rev = await ipc.writeIssueContext(base.rel, base.ctx.start, base.ctx.end, base.ctx.rev, content);
      const end = base.ctx.start + content.split("\n").length;
      saved.current = { rel: base.rel, ctx: { ...base.ctx, end, rev, text: content } };
      notifyNotesChanged();
    } catch (err) {
      if (err instanceof IpcError && err.kind === "conflict") setConflict(true);
      else setFailed(true);
      pending.current = content;
    }
  }, []);

  const load = useCallback(async (next: PeekTarget) => {
    setConflict(false);
    setFailed(false);
    try {
      const read = await ipc.issueContext(next.rel, next.line);
      saved.current = { rel: next.rel, ctx: read };
      pending.current = null;
      setCtx(read);
      setText(read.text);
    } catch {
      saved.current = null;
      setCtx(null);
      setFailed(true);
    }
  }, []);

  // Another task: write what is waiting for the last one first.
  useEffect(() => {
    let live = true;
    void flush().then(() => {
      if (live) void load(target);
    });
    return () => {
      live = false;
    };
  }, [target, flush, load]);

  useEffect(() => () => void flush(), [flush]);

  // Bring the task's line into view (the panel opens at it, not at the heading).
  useEffect(() => {
    const el = area.current;
    if (!el || !ctx) return;
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, (ctx.line - ctx.start - 3) * lineHeight);
  }, [ctx]);

  const edit = (value: string) => {
    setText(value);
    pending.current = value;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_MS);
  };

  const where = target.rel.replace(/\.md$/i, "");

  return (
    <motion.aside
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0, transition: { x: settle(MOTION.panel), opacity: glide(MOTION.quick) } }}
      exit={{ opacity: 0, x: reduce ? 0 : 16, transition: glide(MOTION.normal) }}
      aria-label={t("projects.peek")}
      className="absolute bottom-0 right-0 top-0 z-10 flex w-[min(440px,48%)] flex-col border-l border-line-soft bg-bg shadow-[-12px_0_32px_-24px_rgba(0,0,0,0.35)]"
    >
      <header className="flex items-center gap-1 border-b border-line-soft px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] text-faint" title={where}>
            {where}
          </div>
          <div className="truncate text-[13px] font-medium text-ink">{ctx?.heading ?? t("projects.peekTop")}</div>
        </div>
        <button
          type="button"
          onClick={() => void flush().then(onOpen)}
          title={t("projects.peekOpen")}
          aria-label={t("projects.peekOpen")}
          className="press grid h-7 w-7 place-items-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
        >
          <IconExternalLink size={15} stroke={1.75} />
        </button>
        <button
          type="button"
          onClick={() => void flush().then(onClose)}
          title={t("common.close")}
          aria-label={t("common.close")}
          className="press grid h-7 w-7 place-items-center rounded text-faint transition-colors hover:bg-hover hover:text-ink"
        >
          <IconX size={15} stroke={1.75} />
        </button>
      </header>
      {(conflict || failed) && (
        <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2 text-[12px] text-muted">
          <span className="min-w-0 flex-1">{t(conflict ? "projects.peekConflict" : "projects.peekFailed")}</span>
          <button
            type="button"
            onClick={() => void load(target)}
            className="shrink-0 rounded border border-line px-2 py-0.5 text-[11px] font-medium text-ink transition-colors hover:bg-hover"
          >
            {t("projects.peekReload")}
          </button>
        </div>
      )}
      <textarea
        ref={area}
        value={text}
        disabled={!ctx}
        spellCheck={false}
        onChange={(event) => edit(event.target.value)}
        onBlur={() => void flush()}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "s") {
            event.preventDefault();
            void flush();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className={cx(
          "min-h-0 flex-1 resize-none bg-transparent px-4 py-3 text-[13px] leading-[1.7] text-ink outline-none",
          "[font-family:var(--font-note)]",
        )}
      />
    </motion.aside>
  );
}
