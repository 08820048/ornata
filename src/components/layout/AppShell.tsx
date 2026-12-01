import {
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconFilePlus,
  IconLayoutGrid,
  IconSearch,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { NotesWorkspace } from "@/components/editor/NotesWorkspace";
import { TabBar } from "@/components/editor/TabBar";
import { SPRING_PANEL } from "@/lib/ease";
import { tabOfView } from "@/lib/noteRef";
import { cx, isMac, keyLabel } from "@/lib/utils";
import { clampSidebar, SIDEBAR_DEFAULT, SIDEBAR_STEP } from "@/lib/sidebarWidth";
import { PaneHeader } from "./PaneHeader";
import { Sidebar } from "./Sidebar";
import { ShortcutBar } from "./ShortcutBar";
import { Tooltip } from "@/components/ui/Tooltip";
import { useTabs } from "@/stores/tabs";
import { useUi } from "@/stores/ui";
import { useVault } from "@/stores/vault";
import { useT } from "@/stores/locale";

/** The window's width, kept current: the sidebar may not take more than a share of it. */
function useWindowWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return width;
}

const NO_TRANSITION = { duration: 0 };

export function AppShell() {
  const view = useVault((s) => s.view);
  const split = useTabs((s) => s.split);
  const sidebarHidden = useUi((s) => s.sidebarHidden);
  const focusMode = useUi((s) => s.focusMode);
  const toggleSidebar = useUi((s) => s.toggleSidebar);
  const savedWidth = useUi((s) => s.sidebarWidth);
  const windowWidth = useWindowWidth();
  const width = clampSidebar(savedWidth, windowWidth);
  // While the edge is dragged the width follows the pointer exactly; the
  // spring is only for showing and hiding.
  const [resizing, setResizing] = useState(false);
  const t = useT();

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="relative flex min-h-0 flex-1">
        {/* Collapse by animating width (spring) with the panel clipped at a
          fixed inner width — slides cleanly, no content reflow-jitter. */}
        <motion.div
          animate={{ width: sidebarHidden ? 0 : width }}
          initial={false}
          transition={resizing ? NO_TRANSITION : SPRING_PANEL}
          className="h-full shrink-0 overflow-hidden"
        >
          <div style={{ width }} className="h-full">
            <Sidebar />
          </div>
        </motion.div>

        {!sidebarHidden && (
          <SidebarResizer
            width={width}
            windowWidth={windowWidth}
            label={t("sidebar.resize")}
            onResizing={setResizing}
          />
        )}

        {!focusMode && (
          <SidebarEdgeToggle
            hidden={sidebarHidden}
            width={width}
            resizing={resizing}
            label={`${t("editor.toggleSidebar")} ${keyLabel("⌘\\")}`}
            onClick={toggleSidebar}
          />
        )}

        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Row 1 — titlebar: sidebar toggle + open-note tabs. The strip shares
            the sidebar's panel tone; the active tab takes the content bg so it
            reads as merged with the pane below, code-editor style. */}
          <motion.div
            data-tauri-drag-region
            className={cx(
              "flex h-11 shrink-0 items-stretch gap-1.5 bg-panel pr-3 transition-opacity duration-150",
              focusMode && "opacity-0 hover:opacity-100",
            )}
            animate={{ paddingLeft: sidebarHidden && isMac() ? 84 : 10 }}
            initial={false}
            transition={SPRING_PANEL}
          >
            <TabBar />
          </motion.div>

          {/* Row 2 — the focused note's header. With a split open, every pane
            carries its own header instead (see NotesWorkspace). */}
          {!split && (
            <div
              className={cx(
                "flex h-10 bg-transparent shrink-0 items-center px-3 transition-opacity duration-150",
                focusMode && "opacity-0 hover:opacity-100",
              )}
            >
              <PaneHeader tab={view ? tabOfView(view) : null} focused />
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            {/* Workspace stays mounted (hidden) across view switches — open
              tabs keep their live editors, so returning to notes is instant. */}
            <NotesWorkspace visible={view !== null} />
            {!view && <EmptyState />}
          </div>
        </main>
      </div>
      <ShortcutBar />
    </div>
  );
}

/** Round chevron straddling the sidebar's edge; rides the sidebar's width
 *  spring so it stays glued to the divider while collapsing. */
function SidebarEdgeToggle({
  hidden,
  width,
  resizing,
  label,
  onClick,
}: {
  hidden: boolean;
  width: number;
  resizing: boolean;
  label: string;
  onClick: () => void;
}) {
  const Icon = hidden ? IconChevronRight : IconChevronLeft;
  return (
    <motion.div
      className="absolute top-1/2 z-20 -translate-y-1/2"
      animate={{ left: hidden ? 6 : width - 11 }}
      initial={false}
      transition={resizing ? NO_TRANSITION : SPRING_PANEL}
    >
      <Tooltip label={label} side="right">
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          className="grid size-[22px] place-items-center rounded-full border border-line bg-bg text-faint opacity-70 shadow-sm transition-[opacity,color,transform] duration-100 hover:text-ink hover:opacity-100 active:scale-[0.94]"
        >
          <Icon size={13} stroke={2} />
        </button>
      </Tooltip>
    </motion.div>
  );
}

/**
 * The sidebar's right edge, to drag it wider or narrower. Double-click puts
 * it back to the default; with the keyboard, ← and → step it.
 */
function SidebarResizer({
  width,
  windowWidth,
  label,
  onResizing,
}: {
  width: number;
  windowWidth: number;
  label: string;
  onResizing: (resizing: boolean) => void;
}) {
  const set = (next: number, save: boolean) =>
    useUi.getState().setSidebarWidth(clampSidebar(next, windowWidth), save);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = width;
    let last = width;
    onResizing(true);
    document.body.classList.add("resizing-sidebar");
    const move = (e: PointerEvent) => {
      last = clampSidebar(startWidth + e.clientX - startX, windowWidth);
      useUi.getState().setSidebarWidth(last);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      document.body.classList.remove("resizing-sidebar");
      onResizing(false);
      useUi.getState().setSidebarWidth(last, true);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  return (
    <div
      role="separator"
      data-sidebar-resizer
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      tabIndex={0}
      title={label}
      onPointerDown={onPointerDown}
      onDoubleClick={() => set(SIDEBAR_DEFAULT, true)}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          set(width + (event.key === "ArrowRight" ? SIDEBAR_STEP : -SIDEBAR_STEP), true);
        }
      }}
      className="group absolute inset-y-0 z-10 w-2 -translate-x-1/2 cursor-col-resize outline-none"
      style={{ left: width }}
    >
      <div className="mx-auto h-full w-px bg-transparent transition-colors group-hover:bg-line group-focus-visible:bg-line group-active:bg-ink/40" />
    </div>
  );
}

function AppMark() {
  return (
    <img
      src="/ornata-icon.png"
      width="64"
      height="64"
      alt=""
      aria-hidden="true"
      className="h-16 w-16 rounded-2xl"
    />
  );
}

function EmptyAction({
  icon,
  label,
  keys,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  keys?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-[13px] font-medium text-muted transition-colors duration-100 hover:bg-hover hover:text-ink"
    >
      {icon}
      {label}
      {keys && (
        <kbd className="ml-1 rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10.5px] text-faint">
          {keys}
        </kbd>
      )}
    </button>
  );
}

function EmptyState() {
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const createNote = useVault((s) => s.createNote);
  const t = useT();

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 pb-24">
      <AppMark />
      <div className="text-center">
        <p className="text-[16px] font-semibold tracking-[-0.01em] text-ink">
          {t("editor.emptyTitle")}
        </p>
        <p className="mt-1 text-[13px] text-faint">{t("editor.emptyDetail")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <EmptyAction
          icon={<IconSearch size={14} stroke={2} />}
          label={t("common.search")}
          keys={keyLabel("⌘K")}
          onClick={() => setPaletteOpen(true)}
        />
        <EmptyAction
          icon={<IconFilePlus size={14} stroke={2} />}
          label={t("common.newNote")}
          keys={keyLabel("⌘N")}
          onClick={() => createNote("")}
        />
        <EmptyAction
          icon={<IconLayoutGrid size={14} stroke={2} />}
          label={t("library.title")}
          onClick={() => useVault.getState().setView({ type: "library" })}
        />
        <EmptyAction
          icon={<IconCalendar size={14} stroke={2} />}
          label={t("daily.new")}
          keys={keyLabel("⌘J")}
          onClick={() => void useVault.getState().openDailyNote()}
        />
      </div>
    </div>
  );
}
