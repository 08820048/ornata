import { IconArrowLeft, IconBookmark, IconBookmarkFilled, IconChevronDown, IconFolder, IconHash, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ipc } from "@/lib/ipc";
import { vaultNote } from "@/lib/noteRef";
import type { MessageKey } from "@/lib/i18n";
import type { SearchNote, SearchPart, TagCount, TreeNode } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { sameSearch, useSearch, type SavedSearch } from "@/stores/search";
import { useTabs } from "@/stores/tabs";
import { useVault } from "@/stores/vault";

/** Lines shown per note before "N more". */
const FOLDED_LINES = 5;

/** The `$` filters (`search_query.rs`), offered while one is typed. */
const SYNTAX: { text: string; label: MessageKey }[] = [
  { text: "$updated:7d", label: "search.syntax.updated" },
  { text: "$updated:today", label: "search.syntax.today" },
  { text: "$updated:>30d", label: "search.syntax.stale" },
  { text: "$task", label: "search.syntax.task" },
  { text: "$task:done", label: "search.syntax.taskDone" },
  { text: "$words:>500", label: "search.syntax.words" },
];

/** The word being typed at the end of the query, when it starts a filter. */
function typedFilter(query: string): string | null {
  const word = /(?:^|\s)(\$\S*)$/.exec(query)?.[1];
  return word ?? null;
}

/** A row the keyboard can land on: a note's title or one of its lines. */
type Row = { note: SearchNote; line: number | null; reveal: string | null };

function folders(tree: TreeNode[], out: string[] = []): string[] {
  for (const node of tree) {
    if (node.kind !== "folder") continue;
    out.push(node.rel);
    if (node.children) folders(node.children, out);
  }
  return out;
}

function open(row: Row) {
  const vault = useVault.getState();
  const note = vaultNote(row.note.rel);
  vault.expandTo(row.note.rel);
  vault.setView({ type: "note", note });
  if (row.reveal) useTabs.getState().requestReveal(note, row.reveal);
}

/**
 * Search across every note, in the sidebar: each note with the lines that
 * match, the words marked; a folder and a tag narrow it. Click a line (or
 * move with ↑/↓ and press Enter) to open the note there; the panel stays,
 * so the next hit is one more click away.
 */
export function SearchPanel() {
  const t = useT();
  const query = useSearch((s) => s.query);
  const folder = useSearch((s) => s.folder);
  const tag = useSearch((s) => s.tag);
  const results = useSearch((s) => s.results);
  const loading = useSearch((s) => s.loading);
  const error = useSearch((s) => s.error);
  const focusNonce = useSearch((s) => s.focusNonce);
  const tree = useVault((s) => s.tree);
  const vaultVersion = useVault((s) => s.vaultVersion);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState(-1);
  const saved = useSearch((s) => s.saved);
  const current: SavedSearch = { query: query.trim(), folder, tag };
  const searching = !!(current.query || folder || tag);
  const isSaved = saved.some((s) => sameSearch(s, current));
  const typing = typedFilter(query);
  const offers = typing === null ? [] : SYNTAX.filter((f) => f.text.startsWith(typing.toLowerCase()) && f.text !== typing);
  const takeFilter = (text: string) => {
    useSearch.getState().setQuery(`${query.slice(0, query.length - (typing?.length ?? 0))}${text} `);
    input.current?.focus();
  };

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focusNonce]);

  // Notes changed on disk (or a save changed links): search again, and the tag list may differ.
  useEffect(() => {
    useSearch.getState().refresh();
    void ipc
      .listTags()
      .then(setTags)
      .catch(() => setTags([]));
  }, [vaultVersion]);

  const folderList = useMemo(() => folders(tree), [tree]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const note of results?.notes ?? []) {
      out.push({ note, line: null, reveal: null });
      const shown = unfolded.has(note.rel) ? note.lines : note.lines.slice(0, FOLDED_LINES);
      for (const line of shown) out.push({ note, line: line.line, reveal: line.reveal });
    }
    return out;
  }, [results, unfolded]);

  useEffect(() => {
    setSelected(-1);
    setUnfolded(new Set());
  }, [results]);

  useEffect(() => {
    if (selected < 0) return;
    list.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (rows.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setSelected((at) => Math.min(rows.length - 1, Math.max(0, at + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[selected] ?? rows.find((r) => r.line !== null) ?? rows[0];
      if (row) open(row);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (query) useSearch.getState().setQuery("");
      else useSearch.getState().close();
    }
  };

  const indexOf = useMemo(() => new Map(rows.map((row, i) => [`${row.note.rel}\n${row.line ?? ""}`, i])), [rows]);
  const rowIndex = (note: SearchNote, line: number | null) => indexOf.get(`${note.rel}\n${line ?? ""}`) ?? -1;

  return (
    <div data-search-panel className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pb-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t("search.close")}
            title={t("search.close")}
            onClick={() => useSearch.getState().close()}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint transition-colors hover:bg-hover hover:text-ink"
          >
            <IconArrowLeft size={15} stroke={1.75} />
          </button>
          <div className="relative flex min-w-0 flex-1 items-center">
            <input
              ref={input}
              value={query}
              onChange={(event) => useSearch.getState().setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("search.placeholder")}
              aria-label={t("search.title")}
              spellCheck={false}
              className="h-7 w-full rounded-md border border-line-soft bg-bg pl-2 pr-6 text-[12.5px] text-ink outline-none transition-colors placeholder:text-faint focus:border-line"
            />
            {query && (
              <button
                type="button"
                aria-label={t("search.clear")}
                onClick={() => {
                  useSearch.getState().setQuery("");
                  input.current?.focus();
                }}
                className="absolute right-1 grid h-5 w-5 place-items-center rounded text-faint hover:text-ink"
              >
                <IconX size={12} stroke={2} />
              </button>
            )}
          </div>
          {searching && (
            <button
              type="button"
              aria-label={t(isSaved ? "search.unsave" : "search.save")}
              title={t(isSaved ? "search.unsave" : "search.save")}
              aria-pressed={isSaved}
              onClick={() => useSearch.getState().toggleSaved()}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint transition-colors hover:bg-hover hover:text-ink"
            >
              {isSaved ? <IconBookmarkFilled size={14} /> : <IconBookmark size={14} stroke={1.75} />}
            </button>
          )}
        </div>
        <div className="mt-1.5 flex gap-1">
          <FilterSelect
            icon={<IconFolder size={12} stroke={1.75} />}
            value={folder}
            all={t("search.allFolders")}
            options={folderList.map((rel) => ({ value: rel, label: rel }))}
            onChange={(value) => useSearch.getState().setFolder(value)}
          />
          <FilterSelect
            icon={<IconHash size={12} stroke={1.75} />}
            value={tag}
            all={t("search.allTags")}
            options={tags.map(({ tag: name, count }) => ({ value: name, label: `${name} (${count})` }))}
            onChange={(value) => useSearch.getState().setTag(value)}
          />
        </div>
      </div>

      {offers.length > 0 && (
        <div className="mx-2 mb-2 rounded-md border border-line-soft bg-bg p-1">
          {offers.map((offer) => (
            <button
              key={offer.text}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => takeFilter(offer.text)}
              className="flex w-full items-baseline gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-hover"
            >
              <code className="shrink-0 font-mono text-[11.5px] text-ink">{offer.text}</code>
              <span className="min-w-0 truncate text-[11px] text-faint">{t(offer.label)}</span>
            </button>
          ))}
        </div>
      )}

      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!results && !searching && saved.length > 0 && (
          <div className="pb-2">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{t("search.saved")}</div>
            {saved.map((search) => (
              <div
                key={`${search.query}\n${search.folder ?? ""}\n${search.tag ?? ""}`}
                role="button"
                tabIndex={0}
                onClick={() => useSearch.getState().apply(search)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") useSearch.getState().apply(search);
                }}
                className="group flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12.5px] text-ink transition-colors hover:bg-hover"
              >
                <IconBookmark size={12} stroke={2} className="shrink-0 text-faint" />
                <span className="min-w-0 flex-1 truncate">
                  {search.query || "—"}
                  {(search.folder || search.tag) && (
                    <span className="text-faint">
                      {search.folder ? ` · ${search.folder}` : ""}
                      {search.tag ? ` · #${search.tag}` : ""}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label={t("search.unsave")}
                  onClick={(event) => {
                    event.stopPropagation();
                    useSearch.getState().removeSaved(search);
                  }}
                  className="shrink-0 rounded p-0.5 text-faint opacity-0 transition-opacity hover:text-ink group-hover:opacity-100"
                >
                  <IconX size={12} stroke={2} />
                </button>
              </div>
            ))}
          </div>
        )}
        {error ? (
          <p className="px-2 py-2 text-[12px] text-muted">{error}</p>
        ) : !results ? (
          <p className="px-2 py-2 text-[12px] leading-relaxed text-faint">{t("search.hint")}</p>
        ) : results.totalNotes === 0 ? (
          <p className="px-2 py-2 text-[12px] text-faint">{loading ? "…" : t("search.empty")}</p>
        ) : (
          <>
            <div className={cx("px-2 pb-1.5 text-[11px] text-faint transition-opacity", loading && "opacity-60")}>
              {query.trim()
                ? t("search.summary", { lines: results.totalLines, notes: results.totalNotes })
                : t("search.summaryNotes", { notes: results.totalNotes })}
              {results.totalNotes > results.notes.length &&
                ` · ${t("search.capped", { count: results.notes.length })}`}
            </div>
            {results.notes.map((note) => {
              const folded = !unfolded.has(note.rel) && note.lines.length > FOLDED_LINES;
              const hidden = (folded ? note.lines.length - FOLDED_LINES : 0) + note.more;
              const shown = folded ? note.lines.slice(0, FOLDED_LINES) : note.lines;
              const dir = note.rel.includes("/") ? note.rel.slice(0, note.rel.lastIndexOf("/")) : "";
              const titleRow = rowIndex(note, null);
              return (
                <div key={note.rel} className="mb-1.5">
                  <button
                    type="button"
                    data-selected={selected === titleRow}
                    onClick={() => {
                      setSelected(titleRow);
                      open({ note, line: null, reveal: null });
                    }}
                    className={cx(
                      "flex w-full items-baseline gap-1.5 rounded-md px-2 py-1 text-left transition-colors",
                      selected === titleRow ? "bg-invert text-invert-ink" : "text-ink hover:bg-hover",
                    )}
                  >
                    <span className="min-w-0 truncate text-[12.5px] font-medium" title={note.rel.replace(/\.md$/i, "")}>
                      {note.title}
                    </span>
                    {dir && (
                      <span className={cx("min-w-0 flex-1 truncate text-[11px]", selected === titleRow ? "opacity-70" : "text-faint")}>
                        {dir}
                      </span>
                    )}
                    {note.lines.length + note.more > 0 && (
                      <span className={cx("ml-auto shrink-0 text-[11px] tabular-nums", selected === titleRow ? "opacity-70" : "text-faint")}>
                        {note.lines.length + note.more}
                      </span>
                    )}
                  </button>
                  {shown.map((line) => {
                    const index = rowIndex(note, line.line);
                    const active = selected === index;
                    return (
                      <button
                        key={line.line}
                        type="button"
                        data-selected={active}
                        onClick={() => {
                          setSelected(index);
                          open({ note, line: line.line, reveal: line.reveal });
                        }}
                        className={cx(
                          "block w-full rounded-md py-1 pl-4 pr-2 text-left text-[12px] leading-[1.45] transition-colors",
                          active ? "bg-invert text-invert-ink" : "text-muted hover:bg-hover hover:text-ink",
                        )}
                      >
                        <span className="line-clamp-2 break-words">
                          <Parts parts={line.parts} active={active} />
                        </span>
                      </button>
                    );
                  })}
                  {hidden > 0 && (
                    <button
                      type="button"
                      disabled={!folded}
                      onClick={() => setUnfolded((set) => new Set(set).add(note.rel))}
                      className="flex items-center gap-1 rounded-md py-0.5 pl-4 pr-2 text-[11px] text-faint transition-colors enabled:hover:text-ink disabled:cursor-default"
                    >
                      {folded && <IconChevronDown size={11} stroke={2} />}
                      {t("search.more", { count: hidden })}
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

function Parts({ parts, active }: { parts: SearchPart[]; active: boolean }) {
  return (
    <>
      {parts.map((part, i) =>
        part.hit ? (
          <mark
            key={i}
            className={cx(
              "rounded-[3px] px-px font-medium",
              active ? "bg-transparent text-invert-ink underline underline-offset-2" : "bg-active text-ink",
            )}
          >
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

function FilterSelect({
  icon,
  value,
  all,
  options,
  onChange,
}: {
  icon: React.ReactNode;
  value: string | null;
  all: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string | null) => void;
}) {
  return (
    <label
      className={cx(
        "relative flex h-6 min-w-0 flex-1 items-center gap-1 rounded-md border px-1.5 text-[11.5px] transition-colors",
        value ? "border-line bg-bg text-ink" : "border-line-soft text-faint hover:text-muted",
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{value ?? all}</span>
      <IconChevronDown size={11} stroke={2} className="shrink-0" />
      {/* The native list scrolls and takes the keyboard; it sits invisibly over the chip. */}
      <select
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label={all}
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
