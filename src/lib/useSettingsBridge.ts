import { useEffect } from "react";
import { listenSettings } from "@/lib/settingsSync";
import { applyTypography } from "@/lib/typography";
import { useLocale } from "@/stores/locale";
import { useUi } from "@/stores/ui";
import { useVault } from "@/stores/vault";

/**
 * Mirror settings changes made in the other window into this window's stores.
 * Mounted once per window; local (same-window) emits are filtered out upstream
 * so updates never ping-pong.
 */
export function useSettingsBridge() {
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    void listenSettings((patch) => {
      const vault = useVault.getState();
      if (patch.theme) vault.applyRemoteTheme(patch.theme);
      if (patch.lightPalette || patch.darkPalette) {
        vault.applyRemotePalettes(patch.lightPalette, patch.darkPalette);
      }
      if (patch.language) {
        useLocale.getState().applyRemoteLanguage(patch.language);
      }
      if (patch.outlineSound !== undefined) {
        vault.applyRemoteOutlineSound(patch.outlineSound);
      }
      if (patch.cursorAnimation !== undefined) {
        vault.applyRemoteCursorAnimation(patch.cursorAnimation);
      }
      if (patch.typography) applyTypography(patch.typography);
      if (patch.typewriterScroll !== undefined) {
        useUi.setState({ typewriterScroll: patch.typewriterScroll });
      }
      if (patch.paragraphFocus !== undefined) {
        useUi.setState({ paragraphFocus: patch.paragraphFocus });
      }
      if (patch.imageUpload) vault.applyRemoteImageUpload(patch.imageUpload);
      if (patch.vault) vault.adoptVaultSnapshot(patch.vault);
    })
      .then((un) => {
        if (cancelled) un();
        else unlisten = un;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);
}
