import { toast } from "sonner";
import { ipc } from "@/lib/ipc";
import { vaultNote } from "@/lib/noteRef";
import type { OpenLink } from "@/lib/types";
import { useLibrary } from "@/stores/library";
import { t } from "@/stores/locale";
import { useTabs } from "@/stores/tabs";
import { useUi } from "@/stores/ui";
import { useVault } from "@/stores/vault";

/** Follow one `ornata://` link (`deep_link.rs` has checked it). */
export function followLink(link: OpenLink) {
  switch (link.kind) {
    case "note": {
      const note = vaultNote(link.rel);
      useVault.getState().setView({ type: "note", note });
      if (link.text) useTabs.getState().requestReveal(note, link.text);
      return;
    }
    case "folder":
      useLibrary.getState().setDir(link.rel);
      useVault.getState().setView({ type: "library" });
      return;
    case "search":
      useUi.getState().openPaletteWith(link.query);
      return;
    case "invalid":
      toast.error(t("link.invalid"), { description: link.reason });
  }
}

/** Take every link waiting in the backend and follow it. */
export async function followPendingLinks() {
  const links = await ipc.takeOpenLinks().catch(() => [] as OpenLink[]);
  links.forEach(followLink);
}
