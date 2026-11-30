import { IconFolder, IconFolderOpen } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ipc } from "@/lib/ipc";
import type { MessageKey } from "@/lib/i18n";
import type { ImportKind, ImportReport, ImportSource } from "@/lib/types";
import { track } from "@/lib/usage";
import { useLibrary } from "@/stores/library";
import { useT } from "@/stores/locale";
import { useUi } from "@/stores/ui";
import { useVault } from "@/stores/vault";

const APP: Record<ImportKind, MessageKey> = {
  obsidian: "import.app.obsidian",
  logseq: "import.app.logseq",
  iaWriter: "import.app.iaWriter",
  markdown: "import.app.markdown",
};

/**
 * Import another app's library: the ones found on this computer, or any
 * folder of Markdown files. The import copies into a new vault folder
 * (`import/mod.rs`); the originals are never changed.
 */
export function ImportDialog() {
  const open = useUi((s) => s.importOpen);
  const setOpen = useUi((s) => s.setImportOpen);
  const [sources, setSources] = useState<ImportSource[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const t = useT();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSources(null);
    ipc
      .importSources()
      .then((list) => !cancelled && setSources(list))
      .catch(() => !cancelled && setSources([]));
    return () => {
      cancelled = true;
    };
  }, [open]);

  const done = (report: ImportReport) => {
    setOpen(false);
    void useVault.getState().refreshTree();
    const show = () => {
      useLibrary.getState().setDir(report.folder);
      useVault.getState().setView({ type: "library" });
    };
    toast.success(t("import.done", { count: report.notes, folder: report.folder }), {
      description: report.unresolved > 0 ? t("import.unresolved", { count: report.unresolved }) : undefined,
      action: { label: t("import.show"), onClick: show },
    });
  };

  const run = async (path: string, kind: ImportKind) => {
    if (busy) return;
    setBusy(path);
    try {
      const report = await ipc.importLibrary(path, kind);
      track("import");
      done(report);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const pick = async () => {
    if (busy) return;
    const path = await ipc.chooseImportFolder().catch(() => null);
    if (path) await run(path, "markdown");
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && setOpen(false)}
      ariaLabel={t("import.title")}
      align="top"
      className="mt-[14vh] w-[540px]"
    >
      <div className="border-b border-line-soft px-4 py-3">
        <div className="text-[13px] font-semibold text-ink">{t("import.title")}</div>
        <p className="mt-0.5 text-[12px] leading-relaxed text-faint">{t("import.hint")}</p>
      </div>
      <div className="max-h-[46vh] overflow-y-auto p-2">
        {sources === null ? (
          <p className="px-3 py-6 text-center text-[13px] text-faint">{t("import.looking")}</p>
        ) : sources.length === 0 ? (
          <p className="px-3 py-6 text-center text-[13px] leading-relaxed text-faint">{t("import.none")}</p>
        ) : (
          sources.map((source) => (
            <div key={source.path} className="flex items-center gap-3 rounded-md px-2.5 py-2">
              <IconFolder size={15} stroke={1.75} className="shrink-0 text-faint" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-[13px] text-ink">{source.name}</span>
                  <span className="shrink-0 text-[11px] text-faint">
                    {t(APP[source.kind])} · {t("import.notes", { count: source.notes })}
                  </span>
                </div>
                <div className="truncate text-[11px] text-faint" title={source.path}>
                  {source.path}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void run(source.path, source.kind)}
              >
                {busy === source.path ? t("import.running") : t("import.run")}
              </Button>
            </div>
          ))
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line-soft px-4 py-3">
        <span className="text-[11px] leading-relaxed text-faint">{t("import.folderHint")}</span>
        <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => void pick()}>
          <IconFolderOpen size={14} stroke={1.75} />
          {busy !== null && !sources?.some((s) => s.path === busy) ? t("import.running") : t("import.folder")}
        </Button>
      </div>
    </Modal>
  );
}
