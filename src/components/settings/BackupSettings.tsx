import { useCallback, useEffect, useState } from "react";
import { IconFolderOpen } from "@tabler/icons-react";
import { listen } from "@tauri-apps/api/event";
import { Button } from "@/components/ui/Button";
import { ipc } from "@/lib/ipc";
import type { BackupInfo } from "@/lib/types";
import { useLocale, useT } from "@/stores/locale";
import { toast } from "sonner";
import { SettingBlock, SettingRow } from "@/components/settings/controls";

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Backup folder, the last run's outcome, and a "back up now" button. */
export function BackupSettings() {
  const t = useT();
  const language = useLocale((s) => s.language);
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    ipc.getBackup().then(setInfo).catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
    let off: (() => void) | undefined;
    let cancelled = false;
    listen("ornata-backup", refresh)
      .then((un) => (cancelled ? un() : (off = un)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
      off?.();
    };
  }, [refresh]);

  const backUp = useCallback(async () => {
    setBusy(true);
    try {
      setInfo(await ipc.runBackupNow());
    } catch (err) {
      toast.error(t("toast.backupFailed"), {
        description: err instanceof Error ? err.message : String(err),
      });
      refresh();
    } finally {
      setBusy(false);
    }
  }, [refresh, t]);

  // Picking a folder takes the first backup straight away, so the setting
  // proves itself instead of waiting for the scheduler.
  const adopt = useCallback(
    async (pick: () => Promise<BackupInfo | null>) => {
      try {
        const next = await pick();
        if (!next) return;
        setInfo(next);
        await backUp();
      } catch (err) {
        toast.error(t("toast.backupFailed"), {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [backUp, t],
  );

  if (!info) return null;
  const { folder, suggestions, last } = info;
  const when = last
    ? new Date(last.atMs).toLocaleString(language === "zh-CN" ? "zh-CN" : "en", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";

  const others = suggestions.filter((s) => s.path !== folder);
  return (
    <>
      <SettingRow
        label={t("settings.backup.folder")}
        hint={
          folder ? (
            <span className="break-all font-mono text-[11.5px]">{folder}</span>
          ) : (
            t("settings.backup.none")
          )
        }
        keywords={folder ?? undefined}
      >
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void adopt(() => ipc.chooseBackupFolder())}
        >
          <IconFolderOpen size={13.5} stroke={1.75} />
          {t("settings.backup.choose")}
        </Button>
      </SettingRow>

      {others.length > 0 && (
        <SettingBlock label={t("settings.backup.suggested")} keywords="icloud dropbox">
          <p className="text-[12px] leading-[17px] text-muted">{t("settings.backup.suggested")}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {others.map((s) => (
              <button
                key={s.path}
                type="button"
                disabled={busy}
                onClick={() => void adopt(() => ipc.setBackupFolder(s.path))}
                className="h-7 rounded-full bg-sunken px-3 text-[12px] font-medium text-muted transition-colors duration-100 hover:bg-active hover:text-ink disabled:opacity-60"
              >
                {t("settings.backup.use", { name: s.label })}
              </button>
            ))}
          </div>
        </SettingBlock>
      )}

      {folder && (
        <SettingRow
          label={t("settings.backup.status")}
          hint={
            <span className={last && !last.ok ? "text-danger" : undefined}>
              {!last
                ? t("settings.backup.never")
                : last.ok
                  ? t("settings.backup.last", { when, size: formatBytes(last.size) })
                  : t("settings.backup.failed", { error: last.detail })}
            </span>
          }
        >
          <Button variant="ghost" size="sm" onClick={() => void ipc.revealBackupFolder()}>
            {t("settings.backup.show")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => void ipc.setBackupFolder(null).then(setInfo)}
          >
            {t("settings.backup.off")}
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void backUp()}>
            {busy ? t("settings.backup.running") : t("settings.backup.now")}
          </Button>
        </SettingRow>
      )}
    </>
  );
}
