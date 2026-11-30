import { useEffect, useState } from "react";
import {
  IconLoader2,
} from "@tabler/icons-react";
import { ipc } from "@/lib/ipc";
import type { ImageUploadMode } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { toast } from "sonner";
import { useVault } from "@/stores/vault";
import { useT } from "@/stores/locale";
import { Segmented, SettingBlock, SettingRow } from "@/components/settings/controls";

const MODES: Array<{ value: ImageUploadMode; labelKey: "settings.imageUpload.off" | "settings.imageUpload.custom" }> = [
  { value: "local", labelKey: "settings.imageUpload.off" },
  { value: "custom", labelKey: "settings.imageUpload.custom" },
];

// 1×1 transparent PNG used by "verify upload" — a real, decodable image so
// uploaders that inspect the file (PicGo, imgur, …) accept it.
const VERIFY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export function ImageUploadSettings() {
  const t = useT();
  const upload = useVault((s) => s.imageUpload);
  const setImageUpload = useVault((s) => s.setImageUpload);
  // Local command state: edits stay in the box until blur/Enter so we don't
  // rewrite config.json on every keystroke.
  const [command, setCommand] = useState(upload.command);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setCommand(upload.command);
  }, [upload.command]);

  const commitCommand = () => {
    const next = command.trim();
    if (next === upload.command.trim()) return;
    void setImageUpload({ mode: upload.mode, command: next });
  };

  const verify = async () => {
    const next = command.trim();
    if (!next) {
      toast.info(t("settings.imageUpload.saveFirst"));
      return;
    }
    setVerifying(true);
    try {
      const url = await ipc.uploadImage(VERIFY_PNG_BASE64, "png", next);
      toast.success(
        t("settings.imageUpload.verified", {
          url: url.length > 60 ? `${url.slice(0, 60)}…` : url,
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <>
      <SettingRow label={t("settings.imageUpload.mode")} hint={t("settings.imageUpload.modeDetail")}>
        <Segmented
          id="settings-image-upload"
          value={upload.mode}
          ariaLabel={t("settings.imageUpload")}
          options={MODES.map(({ value, labelKey }) => ({ value, label: t(labelKey) }))}
          onChange={(mode) => void setImageUpload({ mode, command: command.trim() })}
          className="w-[224px]"
        />
      </SettingRow>
      {upload.mode === "custom" && (
        <SettingBlock label={t("settings.imageUpload.commandLabel")} keywords="picgo command 命令">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onBlur={commitCommand}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitCommand();
                  e.currentTarget.blur();
                }
              }}
              placeholder={t("settings.imageUpload.commandPlaceholder")}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={t("settings.imageUpload.commandLabel")}
              className="h-8 min-w-0 flex-1 rounded-lg border border-line-soft bg-panel px-3 font-mono text-[11.5px] text-ink outline-none transition-colors placeholder:text-faint focus:border-faint"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void verify()}
              disabled={verifying}
              className="shrink-0"
            >
              {verifying ? <IconLoader2 size={13.5} stroke={1.75} className="animate-spin" /> : null}
              {verifying ? t("settings.imageUpload.verifying") : t("settings.imageUpload.verify")}
            </Button>
          </div>
          <p className="mt-2 text-[11.5px] leading-4 text-muted">{t("settings.imageUpload.commandHint")}</p>
        </SettingBlock>
      )}
    </>
  );
}
