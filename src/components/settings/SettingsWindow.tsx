import { useEffect, useRef, useState } from "react";
import type { Icon as TablerIcon } from "@tabler/icons-react";
import { motion } from "motion/react";
import {
  IconAdjustmentsHorizontal,
  IconCommand,
  IconFileDownload,
  IconFolders,
  IconInfoCircle,
  IconPalette,
  IconPencil,
  IconPlug,
  IconSearch,
} from "@tabler/icons-react";
import type { MessageKey } from "@/lib/i18n";
import { EASE_OUT } from "@/lib/ease";
import { cx, isMac } from "@/lib/utils";
import { useSettingsBridge } from "@/lib/useSettingsBridge";
import { AppToaster } from "@/components/ui/AppToaster";
import { useLocale, useT } from "@/stores/locale";
import { useVault } from "@/stores/vault";
import {
  AboutSection,
  AgentsSection,
  AppearanceSection,
  EditorSection,
  ExportSection,
  GeneralSection,
  ShortcutsSection,
  VaultSection,
} from "@/components/settings/sections";
import { SettingsPage, SettingsSearch } from "@/components/settings/controls";

type SectionId =
  | "general"
  | "appearance"
  | "editor"
  | "vault"
  | "export"
  | "agents"
  | "shortcuts"
  | "about";

interface Section {
  id: SectionId;
  icon: TablerIcon;
  labelKey: MessageKey;
  render: () => React.ReactNode;
}

/** The pages, in the rail's order. Search reads the rows themselves
 *  (`SettingRow` / `SettingGroup` keywords), so pages carry no keywords. */
const SECTIONS: Section[] = [
  { id: "general", icon: IconAdjustmentsHorizontal, labelKey: "settings.section.general", render: () => <GeneralSection /> },
  { id: "appearance", icon: IconPalette, labelKey: "settings.section.appearance", render: () => <AppearanceSection /> },
  { id: "editor", icon: IconPencil, labelKey: "settings.section.editor", render: () => <EditorSection /> },
  { id: "vault", icon: IconFolders, labelKey: "settings.section.vault", render: () => <VaultSection /> },
  { id: "export", icon: IconFileDownload, labelKey: "settings.section.export", render: () => <ExportSection /> },
  { id: "agents", icon: IconPlug, labelKey: "settings.section.agents", render: () => <AgentsSection /> },
  { id: "shortcuts", icon: IconCommand, labelKey: "settings.section.shortcuts", render: () => <ShortcutsSection /> },
  { id: "about", icon: IconInfoCircle, labelKey: "settings.section.updates", render: () => <AboutSection /> },
];

/**
 * The standalone settings window. Rendered instead of the main workspace when
 * the current Tauri window's label is "settings" (see `main.tsx`). Two panes:
 * the pages on the left; on the right the page — its title, then groups of
 * rows in cards (`controls.tsx`). Searching shows every page narrowed to the
 * rows that match.
 */
export function SettingsWindow() {
  const t = useT();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<SectionId>("general");
  const scrollRef = useRef<HTMLDivElement>(null);

  useSettingsBridge();

  useEffect(() => {
    void useLocale.getState().startup();
    void useVault.getState().hydrateSettings();
  }, []);

  // A section switch starts at the top of its own content.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [active]);

  const searching = query.trim().toLowerCase();
  const current = SECTIONS.find((section) => section.id === active) ?? SECTIONS[0];

  return (
    <div className="flex h-full bg-bg text-ink">
      <aside className="flex w-[212px] shrink-0 flex-col border-r border-line-soft bg-panel">
        {/* drag region + traffic-light clearance (overlay title bar) */}
        <div data-tauri-drag-region className={isMac() ? "h-12 shrink-0" : "h-3 shrink-0"} />

        <div className="px-3 pb-2">
          <label className="relative block">
            <IconSearch
              size={13}
              stroke={2}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("settings.search")}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="h-8 w-full rounded-md border border-line-soft bg-bg pl-7 pr-2 text-[12.5px] text-ink outline-none transition-colors placeholder:text-faint focus:border-line"
            />
          </label>
        </div>

        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            const selected = !searching && section.id === active;
            return (
              <button
                key={section.id}
                type="button"
                aria-current={selected ? "page" : undefined}
                onClick={() => {
                  setQuery("");
                  setActive(section.id);
                }}
                className={cx(
                  "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-100",
                  selected ? "bg-invert text-invert-ink" : "text-muted hover:bg-hover hover:text-ink",
                )}
              >
                <Icon size={15} stroke={1.75} className="shrink-0" />
                <span className="truncate">{t(section.labelKey)}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div data-tauri-drag-region className={isMac() ? "h-12 shrink-0" : "h-3 shrink-0"} />
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[640px] px-8 pb-16 pt-1">
            <SettingsSearch value={searching}>
              {searching ? (
                // Every page at once, each narrowed to the rows that match.
                <>
                  <div className="settings-results space-y-10">
                    {SECTIONS.map((section) => (
                      <SettingsPage key={section.id} title={t(section.labelKey)}>
                        {section.render()}
                      </SettingsPage>
                    ))}
                  </div>
                  <p className="settings-empty py-16 text-center text-[12.5px] text-faint">{t("settings.noResults")}</p>
                </>
              ) : (
                <motion.div
                  key={active}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                >
                  <SettingsPage title={t(current.labelKey)}>{current.render()}</SettingsPage>
                </motion.div>
              )}
            </SettingsSearch>
          </div>
        </div>
      </main>

      <AppToaster />
    </div>
  );
}
