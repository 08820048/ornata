import { AGENT_LOGOS } from "./agentLogoData";

export type AgentLogo = keyof typeof AGENT_LOGOS;

/** First match wins; patterns see the lower-cased name an agent reports for itself. */
const MATCHERS: Array<[RegExp, AgentLogo]> = [
  [/claude[-_ ]?code/, "claudecode"],
  [/claude/, "claude"],
  [/gemini[-_ ]?cli/, "geminicli"],
  [/codex/, "codex"],
  [/openai|chatgpt|gpt/, "openai"],
  [/gemini/, "gemini"],
  [/cursor/, "cursor"],
  [/copilot/, "githubcopilot"],
  [/windsurf|codeium/, "windsurf"],
  [/cline/, "cline"],
  [/qwen/, "qwen"],
  [/deepseek/, "deepseek"],
  [/kimi|moonshot/, "kimi"],
  [/grok/, "grok"],
  [/devin/, "devin"],
  [/opencode/, "opencode"],
  [/(^|[^a-z])amp([^a-z]|$)/, "amp"],
  [/mistral|vibe/, "mistral"],
  [/glm|zhipu|z\.?ai/, "zhipu"],
  [/kiro/, "kiro"],
  [/trae/, "trae"],
  [/(^|[^a-z])pi([^a-z]|$)/, "pi"],
  [/roo[-_ ]?code|(^|[^a-z])roo([^a-z]|$)/, "roocode"],
  [/kilo/, "kilocode"],
  [/qoder/, "qoder"],
  [/codebuddy|code[-_ ]buddy/, "codebuddy"],
  [/junie/, "junie"],
  [/goose/, "goose"],
  [/openhands|open[-_ ]hands/, "openhands"],
  [/lm[-_ ]?studio/, "lmstudio"],
  [/manus/, "manus"],
  [/cherry/, "cherrystudio"],
  [/n8n/, "n8n"],
  [/(^|[^a-z])dify/, "dify"],
  [/coze/, "coze"],
  [/(^|[^a-z])lobe/, "lobehub"],
  // VS Code's own agent is Copilot.
  [/visual studio code|vscode/, "githubcopilot"],
];

/** The logo for the agent that calls itself `name` (e.g. `claude-code`), or null when it is not one we know. */
export function agentLogo(name: string): AgentLogo | null {
  const lower = name.toLowerCase();
  return MATCHERS.find(([pattern]) => pattern.test(lower))?.[1] ?? null;
}

/** The first letter of an agent's name, for agents without a logo ("alma" → "A"); "?" for none. */
export function agentInitial(name: string): string {
  const first = [...name.trim()].find((c) => /[\p{L}\p{N}]/u.test(c));
  return first ? first.toUpperCase() : "?";
}

/** The svg markup of a logo; `color` ones carry their brand colours, the others follow the text colour. */
export const agentLogoArt = (logo: AgentLogo): { color: boolean; evenodd: boolean; svg: string } => AGENT_LOGOS[logo];
