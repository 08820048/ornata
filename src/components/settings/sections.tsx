import {
  IconDeviceDesktop,
  IconFolderOpen,
  IconLanguage,
  IconMoon,
  IconSun,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { MessageKey } from "@/lib/i18n";
import { ipc } from "@/lib/ipc";
import { broadcastSettings } from "@/lib/settingsSync";
import type { Language, Theme } from "@/lib/types";
import { DARK_PALETTES, LIGHT_PALETTES } from "@/lib/palettes";
import { PalettePicker } from "@/components/settings/PalettePicker";
import { Button } from "@/components/ui/Button";
import {
  Kbd,
  Segmented,
  SettingGroup,
  SettingRow,
  Toggle,
} from "@/components/settings/controls";
import { BackupSettings } from "@/components/settings/BackupSettings";
import { ImageUploadSettings } from "@/components/settings/ImageUploadSettings";
import { PdfExportSettings } from "@/components/settings/PdfExportSettings";
import { TypographySettings } from "@/components/settings/TypographySettings";
import { UpdateControl } from "@/components/settings/UpdateControl";
import { SHORTCUTS } from "@/lib/shortcuts";
import { keyLabel } from "@/lib/utils";
import { useLocale, useT } from "@/stores/locale";
import { useVault } from "@/stores/vault";

const THEMES: Array<{ value: Theme; label: MessageKey; icon: typeof IconSun }> = [
  { value: "system", label: "settings.theme.system", icon: IconDeviceDesktop },
  { value: "light", label: "settings.theme.light", icon: IconSun },
  { value: "dark", label: "settings.theme.dark", icon: IconMoon },
];

const LANGUAGES: Array<{ value: Language; label: MessageKey }> = [
  { value: "en", label: "settings.language.en" },
  { value: "zh-CN", label: "settings.language.zhCN" },
];

export function GeneralSection() {
  const t = useT();
  const language = useLocale((s) => s.language);
  const setLanguage = useLocale((s) => s.setLanguage);

  return (
    <>
      <SettingGroup title={t("settings.language")}>
        <SettingRow label={t("settings.language.app")}>
          <Segmented
            id="settings-language"
            value={language}
            ariaLabel={t("settings.language.aria")}
            options={LANGUAGES.map(({ value, label }) => ({
              value,
              label: t(label),
              icon: IconLanguage,
            }))}
            onChange={(value) => void setLanguage(value)}
            className="w-[248px]"
          />
        </SettingRow>
      </SettingGroup>
      <VaultSection />
      <SettingGroup title={t("settings.backup")}>
        <BackupSettings />
      </SettingGroup>
      <SettingGroup title={t("settings.privacy")}>
        <UsageStatsRow />
      </SettingGroup>
    </>
  );
}

/** Read by every process from config.json (`usage.rs`), so saving is enough. */
function UsageStatsRow() {
  const t = useT();
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;
    ipc
      .getUsageStats()
      .then((value) => {
        if (!cancelled) setEnabled(value !== false);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const save = (next: boolean) => {
    setEnabled(next);
    ipc.setUsageStats(next).catch((err) => {
      setEnabled(!next);
      toast.error(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <SettingRow label={t("settings.usageStats")} hint={t("settings.usageStatsDetail")}>
      <Toggle checked={enabled} onChange={save} label={t("settings.usageStats")} />
    </SettingRow>
  );
}

export function AppearanceSection() {
  const t = useT();
  const theme = useVault((s) => s.theme);
  const setTheme = useVault((s) => s.setTheme);
  const lightPalette = useVault((s) => s.lightPalette);
  const darkPalette = useVault((s) => s.darkPalette);
  const setLightPalette = useVault((s) => s.setLightPalette);
  const setDarkPalette = useVault((s) => s.setDarkPalette);

  return (
    <SettingGroup
      title={t("settings.appearance")}
      hint={`${keyLabel("⌘⇧D")} ${t("settings.toCycle")}`}
    >
      <SettingRow label={t("settings.theme")}>
        <Segmented
          id="settings-theme"
          value={theme}
          ariaLabel={t("settings.theme")}
          options={THEMES.map(({ value, label, icon }) => ({
            value,
            label: t(label),
            icon,
          }))}
          onChange={(value) => void setTheme(value)}
          className="w-[268px]"
        />
      </SettingRow>
      <div>
        <p className="text-[13px] text-ink">{t("settings.palette.light")}</p>
        <div className="mt-2.5">
          <PalettePicker
            value={lightPalette}
            palettes={LIGHT_PALETTES}
            onChange={(value) => void setLightPalette(value)}
            ariaLabel={t("settings.palette.light")}
          />
        </div>
      </div>
      <div className="pt-1">
        <p className="text-[13px] text-ink">{t("settings.palette.dark")}</p>
        <div className="mt-2.5">
          <PalettePicker
            value={darkPalette}
            palettes={DARK_PALETTES}
            onChange={(value) => void setDarkPalette(value)}
            ariaLabel={t("settings.palette.dark")}
          />
        </div>
      </div>
    </SettingGroup>
  );
}

export function EditorSection() {
  const t = useT();
  const outlineSound = useVault((s) => s.outlineSound);
  const setOutlineSound = useVault((s) => s.setOutlineSound);
  const cursorAnimation = useVault((s) => s.cursorAnimation);
  const setCursorAnimation = useVault((s) => s.setCursorAnimation);

  return (
    <>
      <SettingGroup title={t("settings.editor")}>
        <SettingRow
          label={t("settings.cursorAnimation")}
          hint={t("settings.cursorAnimationDetail")}
        >
          <Toggle
            checked={cursorAnimation}
            onChange={(value) => void setCursorAnimation(value)}
            label={t("settings.cursorAnimation")}
          />
        </SettingRow>
        <SettingRow
          label={t("settings.outlineSound")}
          hint={t("settings.outlineSoundDetail")}
        >
          <Toggle
            checked={outlineSound}
            onChange={(value) => void setOutlineSound(value)}
            label={t("settings.outlineSound")}
          />
        </SettingRow>
        <TypewriterRow />
        <ParagraphFocusRow />
      </SettingGroup>
      <SettingGroup title={t("settings.typography")}>
        <TypographySettings />
      </SettingGroup>
      <ImageSection />
    </>
  );
}

/** Loaded and saved here, like the typography rows: only the main window's
 *  editor uses it, and it hears about a change through the broadcast. */
function TypewriterRow() {
  const t = useT();
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    let cancelled = false;
    ipc
      .getTypewriterScroll()
      .then((value) => {
        if (!cancelled) setEnabled(value !== false);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const save = (next: boolean) => {
    setEnabled(next);
    broadcastSettings({ typewriterScroll: next });
    ipc.setTypewriterScroll(next).catch((err) => {
      setEnabled(!next);
      broadcastSettings({ typewriterScroll: !next });
      toast.error(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <SettingRow label={t("settings.typewriter")} hint={t("settings.typewriterDetail")}>
      <Toggle checked={enabled} onChange={save} label={t("settings.typewriter")} />
    </SettingRow>
  );
}

/** Saved here and broadcast to the main window, like the typewriter row. */
function ParagraphFocusRow() {
  const t = useT();
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ipc
      .getParagraphFocus()
      .then((value) => {
        if (!cancelled) setEnabled(value === true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const save = (next: boolean) => {
    setEnabled(next);
    broadcastSettings({ paragraphFocus: next });
    ipc.setParagraphFocus(next).catch((err) => {
      setEnabled(!next);
      broadcastSettings({ paragraphFocus: !next });
      toast.error(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <SettingRow label={t("settings.paragraphFocus")} hint={t("settings.paragraphFocusDetail")}>
      <Toggle checked={enabled} onChange={save} label={t("settings.paragraphFocus")} />
    </SettingRow>
  );
}

function ImageSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.imageUpload")}>
      <ImageUploadSettings />
    </SettingGroup>
  );
}

export function ExportSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.pdf")}>
      <PdfExportSettings />
    </SettingGroup>
  );
}

function VaultSection() {
  const t = useT();
  const root = useVault((s) => s.root);
  const chooseVault = useVault((s) => s.chooseVault);

  return (
    <SettingGroup title={t("settings.vault")}>
      <div className="flex items-center gap-2">
        <p
          className="min-w-0 flex-1 truncate rounded-lg border border-line-soft bg-panel px-3 py-2 font-mono text-[11.5px] text-muted"
          title={root}
        >
          {root || t("settings.vaultNone")}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void chooseVault()}
          className="shrink-0"
        >
          <IconFolderOpen size={13.5} stroke={1.75} />
          {t("settings.change")}
        </Button>
      </div>
    </SettingGroup>
  );
}

export function ShortcutsSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.shortcuts")}>
      <div className="overflow-hidden rounded-xl border border-line-soft">
        {Object.values(SHORTCUTS).map((shortcut, i) => (
          <div
            key={shortcut.label}
            className={
              "flex items-center justify-between px-3 py-2 text-[13px] text-muted" +
              (i > 0 ? " border-t border-line-soft" : "")
            }
          >
            <span>{t(shortcut.label)}</span>
            <span className="flex items-center gap-1">
              {shortcut.keys.map((key, j) => (
                <Kbd key={j}>{key}</Kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </SettingGroup>
  );
}

export function UpdatesSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.updates")}>
      <UpdateControl />
    </SettingGroup>
  );
}
