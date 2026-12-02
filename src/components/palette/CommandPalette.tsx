import {
  IconRobot,
  IconCalendar,
  IconFilePlus,
  IconFileText,
  IconBlur,
  IconFocus,
  IconFolderOpen,
  IconKeyboard,
  IconLayoutSidebarRight,
  IconListCheck,
  IconFileImport,
  IconPhotoOff,
  IconPlug,
  IconSearch,
  IconSettings,
  IconTextScan2,
  IconSparkles,
  IconLayoutGrid,
  IconTopologyStar3,
} from "@tabler/icons-react";
import type { Icon as TablerIcon } from "@tabler/icons-react";
import { openPath } from "@tauri-apps/plugin-opener";
import { motion } from "motion/react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ipc } from "@/lib/ipc";
import { releaseNotes } from "@/lib/whatsNew";
import packageInfo from "../../../package.json";
import { SPRING_LAYOUT } from "@/lib/ease";
import { closeSplitKeepingFocus } from "@/lib/closePane";
import { openRelAside } from "@/lib/openAside";
import { vaultNote } from "@/lib/noteRef";
import { flattenNotes } from "@/lib/tree";
import type { SearchHit, TreeNode } from "@/lib/types";
import { cx, keyLabel, parentDir } from "@/lib/utils";
import { Modal } from "@/components/ui/Modal";
import { useProjects } from "@/stores/projects";
import { useAgentActivity } from "@/stores/agentActivity";
import { toast } from "sonner";
import { useTabs } from "@/stores/tabs";
import { useUi } from "@/stores/ui";
import { useSearch } from "@/stores/search";
import { activeDir, useVault } from "@/stores/vault";
import { useT } from "@/stores/locale";

interface PaletteItem {
  id: string;
  label: string;
  /** Dim breadcrumb of the containing folder, e.g. "projects / research". */
  path?: string;
  hint?: string;
  shortcut?: string;
  icon: TablerIcon;
  run: () => void;
  /** ⌘↵: open beside the focused note (notes only). */
  runAside?: () => void;
}

/** "projects/research/deep.md" → "projects / research" ("" for root notes). */
function folderRoute(rel: string) {
  const dir = parentDir(rel);
  return dir ? dir.split("/").join(" / ") : undefined;
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const status = useVault((s) => s.status);
  const tree = useVault((s) => s.tree);
  const recentNotes = useVault((s) => s.recentNotes);
  const split = useTabs((s) => s.split);
  const asideIntent = useUi((s) => s.paletteAside);
  const t = useT();

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [templates, setTemplates] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery(useUi.getState().paletteQuery);
      useUi.setState({ paletteQuery: "" });
      setHits([]);
      setSelected(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // content search, debounced
  useEffect(() => {
    if (!open || status !== "ready") return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      return;
    }
    const timer = setTimeout(() => {
      ipc
        .searchNotes(trimmed, 12)
        .then(setHits)
        .catch(() => setHits([]));
    }, 120);
    return () => clearTimeout(timer);
  }, [query, open, status]);

  useEffect(() => {
    if (!open) return;
    ipc
      .listTemplates()
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, [open]);

  const close = () => setOpen(false);

  // Defer the action past the next paint so the close animation is actually
  // visible before any heavy work it triggers (e.g. mounting a fresh Tiptap
  // editor) blocks the main thread. rAF fires *before* paint, so it doesn't
  // help here — a macrotask does.
  const runDeferred = (run: () => void) => {
    close();
    setTimeout(run, 0);
  };

  const items = useMemo<PaletteItem[]>(() => {
    const vault = useVault.getState();
    const q = query.trim().toLowerCase();

    const actions: PaletteItem[] = [
      {
        id: "new-note",
        label: t("common.newNote"),
        shortcut: keyLabel("⌘N"),
        icon: IconFilePlus,
        run: () => vault.createNote(activeDir(vault)),
      },
      ...(vault.view?.type === "note"
        ? [
            {
              id: "save-template",
              label: t("templates.save"),
              icon: IconFilePlus,
              run: () => useUi.getState().setSaveTemplateOpen(true),
            },
          ]
        : []),
      {
        id: "reveal-templates",
        label: t("templates.reveal"),
        icon: IconFolderOpen,
        run: () => void ipc.revealTemplates(),
      },
      {
        id: "link-graph",
        label: t("graph.title"),
        icon: IconTopologyStar3,
        run: () => useVault.getState().setView({ type: "graph" }),
      },
      {
        id: "library",
        label: t("library.title"),
        icon: IconLayoutGrid,
        run: () => useVault.getState().setView({ type: "library" }),
      },
      {
        id: "projects",
        label: t("tasks.title"),
        icon: IconListCheck,
        run: () => useProjects.getState().open(useProjects.getState().selected),
      },
      {
        id: "agent-activity",
        label: t("activity.title"),
        icon: IconRobot,
        run: () => useAgentActivity.getState().setWindowOpen(true),
      },
      {
        id: "follow-agents",
        label: t("activity.follow"),
        icon: IconRobot,
        run: () => {
          const on = !useAgentActivity.getState().follow;
          useAgentActivity.getState().setFollow(on);
          toast(t(on ? "activity.followOn" : "activity.followOff"));
        },
      },
      {
        id: "whats-new",
        label: t("whatsNew.title"),
        icon: IconSparkles,
        run: () => useUi.getState().setWhatsNew(releaseNotes(packageInfo.version)),
      },
      {
        id: "import",
        label: t("palette.import"),
        icon: IconFileImport,
        run: () => useUi.getState().setImportOpen(true),
      },
      {
        id: "cleanup-assets",
        label: t("assets.cleanup"),
        icon: IconPhotoOff,
        run: () => useUi.getState().setUnusedAssetsOpen(true),
      },
      {
        id: "daily-note",
        label: t("daily.new"),
        shortcut: keyLabel("⌘J"),
        icon: IconCalendar,
        run: () => void vault.openDailyNote(),
      },
      ...templates.map(
        (name): PaletteItem => ({
          id: `template-${name}`,
          label: t("templates.newFrom", { name }),
          icon: IconFilePlus,
          run: () => void vault.createNoteFromTemplate(name),
        }),
      ),
      {
        id: "open-markdown",
        label: t("palette.openMarkdown"),
        shortcut: keyLabel("⌘O"),
        icon: IconFolderOpen,
        run: () => vault.chooseExternalNotes(),
      },
      {
        id: "reveal-vault",
        label: t("palette.revealVault"),
        icon: IconFolderOpen,
        run: () => {
          if (vault.root) void openPath(vault.root);
        },
      },
      ...(split
        ? [
            {
              id: "close-split",
              label: t("split.close"),
              icon: IconLayoutSidebarRight,
              run: () => closeSplitKeepingFocus(),
            },
          ]
        : []),
      {
        id: "open-mcp",
        label: t("palette.openMcp"),
        icon: IconPlug,
        run: () => useUi.getState().setMcpOpen(true),
      },
      {
        id: "toggle-focus-mode",
        label: t("palette.toggleFocus"),
        shortcut: keyLabel("⌘⇧F"),
        icon: IconFocus,
        run: () => useUi.getState().toggleFocusMode(),
      },
      {
        id: "toggle-paragraph-focus",
        label: t("palette.paragraphFocus"),
        shortcut: keyLabel("⌘⇧P"),
        icon: IconBlur,
        run: () => useUi.getState().toggleParagraphFocus(),
      },
      {
        id: "toggle-shortcut-bar",
        label: t("palette.toggleShortcutBar"),
        icon: IconKeyboard,
        run: () => useUi.getState().toggleShortcutBar(),
      },
      {
        id: "settings",
        label: t("common.settings"),
        shortcut: keyLabel("⌘,"),
        icon: IconSettings,
        run: () => void ipc.openSettingsWindow(),
      },
    ].filter((a) => !q || a.label.toLowerCase().includes(q));

    const noteItems: PaletteItem[] = q
      ? hits.map((hit) => ({
          id: `note-${hit.rel}`,
          label: hit.title,
          path: folderRoute(hit.rel),
          hint: hit.titleMatch ? undefined : hit.snippet,
          icon: IconFileText,
          runAside: () => openRelAside(hit.rel),
          run: () => {
            vault.expandTo(hit.rel);
            vault.setView({ type: "note", note: vaultNote(hit.rel) });
            // Content matches jump straight to the matched term.
            if (!hit.titleMatch && hit.term) {
              useTabs.getState().requestReveal(vaultNote(hit.rel), hit.term);
            }
          },
        }))
      : (() => {
          const byRel = new Map(
            flattenNotes(tree).map((node) => [node.rel, node]),
          );
          return recentNotes
            .map((rel) => byRel.get(rel))
            .filter((node): node is TreeNode => node !== undefined)
            .slice(0, 6)
            .map((node) => ({
              id: `note-${node.rel}`,
              label: node.name,
              path: folderRoute(node.rel),
              icon: IconFileText,
              runAside: () => openRelAside(node.rel),
              run: () => {
                vault.expandTo(node.rel);
                vault.setView({ type: "note", note: vaultNote(node.rel) });
              },
            }));
        })();

    // Picking a note for a new pane: notes only, never the app actions.
    if (asideIntent) return noteItems;
    // Every place the words occur, in the sidebar's search panel.
    const searchAll: PaletteItem[] = q
      ? [
          {
            id: "search-all",
            label: t("palette.searchAll", { query: query.trim() }),
            shortcut: keyLabel("⌘⇧K"),
            icon: IconTextScan2,
            run: () => useSearch.getState().show(query.trim()),
          },
        ]
      : [];
    return q ? [...noteItems, ...searchAll, ...actions] : [...actions, ...noteItems];
  }, [query, hits, tree, recentNotes, split, asideIntent, t]);

  // Index where the "Recent" section starts (no query only), for the header.
  const recentStart = query.trim()
    ? -1
    : items.findIndex((i) => i.id.startsWith("note-"));

  // Tracks whether the last selection change came from the keyboard. Only
  // keyboard nav scrolls the list — mouse selection must not, or the scroll
  // shifts rows under a stationary cursor and retriggers hover (flicker).
  const keyboardNav = useRef(false);

  useEffect(() => {
    keyboardNav.current = false;
    setSelected(0);
  }, [items.length, query]);

  useEffect(() => {
    if (!keyboardNav.current) return;
    listRef.current
      ?.querySelector('[data-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  if (status !== "ready" && open) {
    // no vault yet — palette has nothing to act on
    return null;
  }

  return (
    <Modal
      open={open}
      onClose={close}
      ariaLabel={t("palette.aria")}
      align="top"
      className="mt-[16vh] w-[560px]"
    >
      <div>
        <div className="flex items-center gap-2.5 border-b border-line-soft px-4">
              <IconSearch size={15} stroke={2} className="shrink-0 text-faint" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("palette.placeholder")}
                className="h-12 w-full bg-transparent text-[14.5px] text-ink outline-none placeholder:text-faint"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    close();
                  } else if (event.key === "ArrowDown") {
                    event.preventDefault();
                    keyboardNav.current = true;
                    setSelected((i) => Math.min(i + 1, items.length - 1));
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    keyboardNav.current = true;
                    setSelected((i) => Math.max(i - 1, 0));
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    const item = items[selected];
                    if (!item) return;
                    const aside = event.metaKey || event.ctrlKey || asideIntent ? item.runAside : undefined;
                    runDeferred(aside ?? item.run);
                  }
                }}
              />
            </div>

            <motion.div
              ref={listRef}
              layoutRoot
              className="max-h-[320px] overflow-y-auto p-1.5"
            >
              {items.map((item, index) => (
                <Fragment key={item.id}>
                  {index === recentStart && (
                    <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                      {t("palette.recent")}
                    </p>
                  )}
                  <button
                    type="button"
                    data-selected={index === selected}
                    className={cx(
                      "relative flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left transition-colors duration-75",
                      index === selected ? "text-ink" : "text-muted",
                    )}
                    onMouseMove={() => {
                      if (selected !== index) {
                        keyboardNav.current = false;
                        setSelected(index);
                      }
                    }}
                    onClick={() => runDeferred((asideIntent ? item.runAside : undefined) ?? item.run)}
                  >
                    {index === selected && (
                      <motion.div
                        layoutId="palette-active"
                        transition={SPRING_LAYOUT}
                        className="absolute inset-0 rounded bg-active"
                      />
                    )}
                    <item.icon
                      size={15}
                      stroke={1.75}
                      className="relative z-10 shrink-0"
                    />
                    <span className="relative z-10 max-w-[55%] shrink-0 truncate text-[13.5px] font-medium leading-normal">
                      {item.label}
                    </span>
                    {item.path && (
                      <span className="relative z-10 min-w-0 shrink truncate text-[11.5px] leading-normal text-faint">
                        {item.path}
                      </span>
                    )}
                    {item.shortcut && (
                      <kbd className="relative z-10 ml-auto shrink-0 rounded bg-sunken px-1.5 py-px font-sans text-[11px] font-medium text-muted">
                        {item.shortcut}
                      </kbd>
                    )}
                    {item.hint && (
                      <span className="relative z-10 ml-auto min-w-0 shrink-0 truncate pl-2 text-right text-[11.5px] text-faint">
                        {item.hint}
                      </span>
                    )}
                  </button>
                </Fragment>
              ))}
              {items.length === 0 && (
                <p className="px-3 py-8 text-center text-[13px] text-faint">
                  {t("palette.nothingFound", { query: query.trim() })}
                </p>
              )}
            </motion.div>
      </div>
    </Modal>
  );
}
