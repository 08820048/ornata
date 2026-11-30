import {
  IconArrowUpRight,
  IconDeviceDesktop,
  IconFileImport,
  IconFolderOpen,
  IconLanguage,
  IconMoon,
  IconSun,
} from "@tabler/icons-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { MessageKey } from "@/lib/i18n";
import { ipc } from "@/lib/ipc";
import { broadcastSettings, type SettingsPatch } from "@/lib/settingsSync";
import type { Language, Theme } from "@/lib/types";
import { DARK_PALETTES, LIGHT_PALETTES } from "@/lib/palettes";
import { UPDATES_URL } from "@/lib/whatsNew";
import { PalettePicker } from "@/components/settings/PalettePicker";
import { Button } from "@/components/ui/Button";
import {
  Kbd,
  Segmented,
  SettingBlock,
  SettingGroup,
  SettingRow,
  Toggle,
} from "@/components/settings/controls";
import { BackupSettings } from "@/components/settings/BackupSettings";
import { ImageUploadSettings } from "@/components/settings/ImageUploadSettings";
import { PdfExportSettings } from "@/components/settings/PdfExportSettings";
import { TypographySettings } from "@/components/settings/TypographySettings";
import { UpdateControl } from "@/components/settings/UpdateControl";
import { McpPanel } from "@/components/mcp/McpPanel";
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

const SITE = "https://ornata.app";
const REPO = "https://github.com/08820048/ornata";

/** Pages of the settings window (SettingsWindow.tsx lists them). */

export function GeneralSection() {
  const t = useT();
  const language = useLocale((s) => s.language);
  const setLanguage = useLocale((s) => s.setLanguage);

  return (
    <>
      <SettingGroup title={t("settings.language")} keywords="language 语言">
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
      <SettingGroup title={t("settings.privacy")} keywords="privacy telemetry statistics 隐私 统计 遥测">
        <ConfigToggle
          label={t("settings.usageStats")}
          hint={t("settings.usageStatsDetail")}
          load={ipc.getUsageStats}
          save={ipc.setUsageStats}
          fallback
        />
      </SettingGroup>
    </>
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
    <>
      <SettingGroup title={t("settings.theme")} keywords="theme dark light system 主题 深色 浅色 模式">
        <SettingRow label={t("settings.theme.mode")} hint={`${keyLabel("⌘⇧D")} ${t("settings.toCycle")}`}>
          <Segmented
            id="settings-theme"
            value={theme}
            ariaLabel={t("settings.theme")}
            options={THEMES.map(({ value, label, icon }) => ({ value, label: t(label), icon }))}
            onChange={(value) => void setTheme(value)}
            className="w-[268px]"
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t("settings.palette.light")} keywords="palette colour color 配色 颜色">
        <SettingBlock label={t("settings.palette.light")}>
          <PalettePicker
            value={lightPalette}
            palettes={LIGHT_PALETTES}
            onChange={(value) => void setLightPalette(value)}
            ariaLabel={t("settings.palette.light")}
          />
        </SettingBlock>
      </SettingGroup>
      <SettingGroup title={t("settings.palette.dark")} keywords="palette colour color 配色 颜色">
        <SettingBlock label={t("settings.palette.dark")}>
          <PalettePicker
            value={darkPalette}
            palettes={DARK_PALETTES}
            onChange={(value) => void setDarkPalette(value)}
            ariaLabel={t("settings.palette.dark")}
          />
        </SettingBlock>
      </SettingGroup>
      <SettingGroup title={t("settings.typography")} keywords="font size width line height 字号 行宽 行高 排版">
        <TypographySettings />
      </SettingGroup>
    </>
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
      <SettingGroup title={t("settings.writing")} keywords="focus typewriter 专注 打字机 写作">
        <ConfigToggle
          label={t("settings.typewriter")}
          hint={t("settings.typewriterDetail")}
          load={ipc.getTypewriterScroll}
          save={ipc.setTypewriterScroll}
          patch={(typewriterScroll) => ({ typewriterScroll })}
          fallback
        />
        <ConfigToggle
          label={t("settings.paragraphFocus")}
          hint={t("settings.paragraphFocusDetail")}
          load={ipc.getParagraphFocus}
          save={ipc.setParagraphFocus}
          patch={(paragraphFocus) => ({ paragraphFocus })}
          fallback={false}
        />
        <SettingRow label={t("settings.cursorAnimation")} hint={t("settings.cursorAnimationDetail")} keywords="caret 光标">
          <Toggle
            checked={cursorAnimation}
            onChange={(value) => void setCursorAnimation(value)}
            label={t("settings.cursorAnimation")}
          />
        </SettingRow>
        <SettingRow label={t("settings.outlineSound")} hint={t("settings.outlineSoundDetail")} keywords="sound 音效">
          <Toggle
            checked={outlineSound}
            onChange={(value) => void setOutlineSound(value)}
            label={t("settings.outlineSound")}
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t("settings.imageUpload")} keywords="image upload picgo 图片 上传 图床">
        <ImageUploadSettings />
      </SettingGroup>
    </>
  );
}

export function VaultSection() {
  const t = useT();
  const root = useVault((s) => s.root);
  const chooseVault = useVault((s) => s.chooseVault);
  const name = root ? root.split(/[\\/]/).filter(Boolean).pop() : null;

  return (
    <>
      <SettingGroup title={t("settings.vault.location")} keywords="vault folder path 仓库 笔记库 文件夹 路径">
        <SettingRow
          label={name ?? t("settings.vaultNone")}
          hint={root ? <span className="break-all font-mono text-[11.5px]">{root}</span> : undefined}
          keywords={root}
        >
          <Button variant="outline" size="sm" onClick={() => void chooseVault()}>
            <IconFolderOpen size={13.5} stroke={1.75} />
            {t("settings.change")}
          </Button>
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t("settings.vault.import")} keywords="import obsidian logseq typora 导入">
        <SettingRow label={t("palette.import")} hint={t("settings.vault.importDetail")}>
          <Button variant="outline" size="sm" disabled={!root} onClick={() => void ipc.showInMain("import")}>
            <IconFileImport size={13.5} stroke={1.75} />
            {t("settings.vault.importRun")}
          </Button>
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t("settings.backup")} hint={t("settings.backup.detail")} keywords="backup zip icloud dropbox 备份">
        <BackupSettings />
      </SettingGroup>
    </>
  );
}

export function ExportSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.pdf")} keywords="pdf export paper margin a4 letter 导出 纸张 页边距">
      <PdfExportSettings />
    </SettingGroup>
  );
}

export function AgentsSection() {
  return <McpPanel />;
}

export function ShortcutsSection() {
  const t = useT();
  return (
    <SettingGroup title={t("settings.shortcuts")} keywords="keyboard keys 快捷键 按键">
      {Object.values(SHORTCUTS).map((shortcut) => (
        <SettingRow key={shortcut.label} label={t(shortcut.label)}>
          <span className="flex items-center gap-1">
            {shortcut.keys.map((key, j) => (
              <Kbd key={j}>{key}</Kbd>
            ))}
          </span>
        </SettingRow>
      ))}
    </SettingGroup>
  );
}

export function AboutSection() {
  const t = useT();
  const language = useLocale((s) => s.language);
  const link = (label: string, hint: string, url: string) => (
    <SettingRow label={label} hint={hint}>
      <Button variant="ghost" size="sm" onClick={() => void openUrl(url)}>
        {t("settings.about.open")}
        <IconArrowUpRight size={13} stroke={1.75} />
      </Button>
    </SettingRow>
  );

  return (
    <>
      <SettingGroup title={t("settings.updates")} keywords="version update upgrade 版本 更新 升级">
        <SettingBlock label={t("settings.updates")} keywords="version update upgrade 版本 更新 升级" className="p-0">
          <UpdateControl />
        </SettingBlock>
      </SettingGroup>
      <SettingGroup title={t("settings.about.more")} keywords="website github feedback changelog 官网 反馈 更新说明">
        <SettingRow label={t("whatsNew.title")} hint={t("settings.about.whatsNewDetail")}>
          <Button variant="ghost" size="sm" onClick={() => void ipc.showInMain("whatsNew")}>
            {t("settings.about.show")}
          </Button>
        </SettingRow>
        {link(t("settings.about.changelog"), t("settings.about.changelogDetail"), UPDATES_URL[language])}
        {link(t("settings.about.website"), "ornata.app", SITE)}
        {link(t("settings.about.feedback"), t("settings.about.feedbackDetail"), `${REPO}/discussions`)}
      </SettingGroup>
    </>
  );
}

/**
 * An on/off setting kept in config.json: loaded when shown, saved on change,
 * and (with `patch`) broadcast so the main window follows at once.
 */
function ConfigToggle({
  label,
  hint,
  load,
  save,
  patch,
  fallback,
}: {
  label: string;
  hint: string;
  load: () => Promise<boolean>;
  save: (enabled: boolean) => Promise<void>;
  patch?: (enabled: boolean) => SettingsPatch;
  fallback: boolean;
}) {
  const [enabled, setEnabled] = useState(fallback);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((value) => {
        if (!cancelled) setEnabled(typeof value === "boolean" ? value : fallback);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [load, fallback]);

  const change = (next: boolean) => {
    setEnabled(next);
    if (patch) broadcastSettings(patch(next));
    save(next).catch((err) => {
      setEnabled(!next);
      if (patch) broadcastSettings(patch(!next));
      toast.error(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <SettingRow label={label} hint={hint}>
      <Toggle checked={enabled} onChange={change} label={label} />
    </SettingRow>
  );
}
