import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { agentInitial, agentLogo, agentLogoArt } from "@/components/projects/agentLogos";

/**
 * Marks on the blocks an agent just changed in the open note (its write came
 * in from disk, or was merged into unsaved typing): a faint bar beside each
 * changed block and, at the first of each run, the agent's logo, which opens
 * the change as a diff (`SHOW_CHANGE`). They fade after `MARK_MS` and are
 * mapped through edits meanwhile; nothing is written to the note.
 */
export interface ChangeMark {
  /** The note, so only its pane answers. */
  rel: string;
  /** The agent's own name, or null when it isn't known. */
  by: string | null;
  before: string;
  after: string;
  at: number;
}

/** Asks the pane showing `detail.rel` to show `detail` (a `ChangeMark`) as a diff. */
export const SHOW_CHANGE = "ornata:show-change";
/** How long the marks stay (the last 2s of it a fade, in CSS). */
export const MARK_MS = 15_000;

const key = new PluginKey<DecorationSet>("changeMarks");

type Meta = { add: { blocks: number[]; mark: ChangeMark; label: string } } | { clear: true };

function logoButton(mark: ChangeMark, label: string): HTMLElement {
  const holder = document.createElement("div");
  holder.className = "change-mark-holder";
  holder.contentEditable = "false";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "change-mark-agent";
  button.title = label;
  button.setAttribute("aria-label", label);
  const logo = mark.by ? agentLogo(mark.by) : null;
  if (logo) {
    const { svg, evenodd } = agentLogoArt(logo);
    // Static markup bundled with the app (agentLogoData.ts), never user input.
    button.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"${evenodd ? ' fill-rule="evenodd" clip-rule="evenodd"' : ""} aria-hidden="true">${svg}</svg>`;
  } else if (mark.by) {
    // An agent we have no logo for: its initial, as elsewhere (AgentMark).
    const initial = document.createElement("span");
    initial.className = "change-mark-initial";
    initial.textContent = agentInitial(mark.by);
    button.append(initial);
  } else {
    button.classList.add("change-mark-dot");
  }
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", (event) => {
    event.preventDefault();
    window.dispatchEvent(new CustomEvent(SHOW_CHANGE, { detail: mark }));
  });
  holder.append(button);
  return holder;
}

function build(doc: EditorView["state"]["doc"], blocks: number[], mark: ChangeMark, label: string): DecorationSet {
  const wanted = new Set(blocks);
  const decorations: Decoration[] = [];
  let previous = -2;
  doc.forEach((node, pos, index) => {
    if (!wanted.has(index)) return;
    decorations.push(Decoration.node(pos, pos + node.nodeSize, { class: "change-mark" }));
    if (index !== previous + 1) {
      decorations.push(Decoration.widget(pos, () => logoButton(mark, label), { side: -1, key: `change-${mark.at}-${index}` }));
    }
    previous = index;
  });
  return DecorationSet.create(doc, decorations);
}

export function markChanges(view: EditorView, blocks: number[], mark: ChangeMark, label: string) {
  if (blocks.length === 0) return;
  view.dispatch(view.state.tr.setMeta(key, { add: { blocks, mark, label } } satisfies Meta).setMeta("addToHistory", false));
}

export function clearChanges(view: EditorView) {
  if (key.getState(view.state) === DecorationSet.empty) return;
  view.dispatch(view.state.tr.setMeta(key, { clear: true } satisfies Meta).setMeta("addToHistory", false));
}

/** The text of each top-level block, as `changedBlocks` compares them. */
export function blockTexts(view: EditorView): string[] {
  const out: string[] = [];
  view.state.doc.forEach((node) => out.push(`${node.type.name}:${node.textContent}`));
  return out;
}

export const ChangeMarks = Extension.create({
  name: "changeMarks",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(key) as Meta | undefined;
            if (meta && "clear" in meta) return DecorationSet.empty;
            if (meta && "add" in meta) return build(tr.doc, meta.add.blocks, meta.add.mark, meta.add.label);
            return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
          },
        },
        props: {
          decorations: (state) => key.getState(state),
        },
      }),
    ];
  },
});
