import { IconArrowBackUp, IconStack2, IconX } from "@tabler/icons-react";
import { Tooltip } from "@/components/ui/Tooltip";
import { noteKey, noteTitle } from "@/lib/noteRef";
import { useT } from "@/stores/locale";
import { useTray } from "@/stores/tray";

/**
 * The tray in the sidebar, above the notes: tabs set aside, each a click
 * from coming back where it was; "put all back" and "clear" (which forgets
 * them — nothing is moved or deleted). Hidden while empty.
 */
export function TraySection() {
  const t = useT();
  const items = useTray((s) => s.items);
  if (items.length === 0) return null;
  return (
    <div className="px-2 pb-2">
      <div className="flex items-center gap-1 pl-2 pb-1">
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
          {t("tray.title")} <span className="tabular-nums">{items.length}</span>
        </span>
        <Tooltip label={t("tray.putAllBack")}>
          <button
            type="button"
            aria-label={t("tray.putAllBack")}
            onClick={() => useTray.getState().putBack()}
            className="press grid h-6 w-6 place-items-center rounded-md text-faint transition-colors hover:bg-hover hover:text-muted"
          >
            <IconArrowBackUp size={14} stroke={1.75} />
          </button>
        </Tooltip>
        <Tooltip label={t("tray.clear")}>
          <button
            type="button"
            aria-label={t("tray.clear")}
            onClick={() => useTray.getState().clear()}
            className="press grid h-6 w-6 place-items-center rounded-md text-faint transition-colors hover:bg-hover hover:text-muted"
          >
            <IconX size={14} stroke={1.75} />
          </button>
        </Tooltip>
      </div>
      {items.map((item) => {
        const title = noteTitle(item.note);
        return (
          <div
            key={noteKey(item.note)}
            role="button"
            tabIndex={0}
            title={item.note.kind === "vault" ? item.note.rel : item.note.path}
            onClick={() => useTray.getState().putBack([item])}
            onKeyDown={(event) => {
              if (event.key === "Enter") useTray.getState().putBack([item]);
            }}
            className="group flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-hover"
          >
            <IconStack2 size={12} stroke={2} className="shrink-0 text-faint" />
            <span className="min-w-0 flex-1 truncate">{title}</span>
            <button
              type="button"
              aria-label={t("tray.remove")}
              onClick={(event) => {
                event.stopPropagation();
                useTray.getState().remove(item.note);
              }}
              className="shrink-0 rounded p-0.5 text-faint opacity-0 transition-opacity duration-100 hover:text-ink group-hover:opacity-100"
            >
              <IconX size={12} stroke={2} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
