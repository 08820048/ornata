import { useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/ui/CopyButton";
import type { MessageKey } from "@/lib/i18n";
import {
  connectedClients,
  mcpState,
  serverCommand,
  setupCommands,
  stdioCommand,
  type SetupCommand,
} from "@/lib/mcpSetup";
import type { CliAccess } from "@/lib/types";
import { cx } from "@/lib/utils";
import { useT } from "@/stores/locale";
import { useMcp, useMcpPolling } from "@/stores/mcp";
import { Button } from "@/components/ui/Button";
import { SettingBlock, SettingGroup, SettingRow } from "@/components/settings/controls";

const LEVELS: CliAccess[] = ["off", "readOnly", "readWrite", "full"];

/**
 * MCP controls in the settings' grouped cards: the server, this vault's
 * access, one agent's setup at a time (tabs), then the token and the command
 * line tool. Shared by the MCP dialog and Settings › Agents.
 */
export function McpPanel() {
  const t = useT();
  const status = useMcp((s) => s.status);
  const [busy, setBusy] = useState(false);
  const [agent, setAgent] = useState<SetupCommand["id"]>("claude");
  useMcpPolling();

  const report = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : String(error));

  if (!status?.vaultPath) {
    return <p className="py-6 text-[13px] text-faint">{t("mcp.noVault")}</p>;
  }

  const state = mcpState(status);
  const connected = state === "server" || state === "stdio";
  const installed = status.installedAt !== null;
  // Before the first Connect there is no token yet; say so instead of a blank.
  const token = status.server.token || t("mcp.token.pending");
  const commands = setupCommands(status.executable, installed, status.server.port, token);
  const current = commands.find((command) => command.id === agent) ?? commands[0];
  const vaultName = status.vaultPath.split("/").filter(Boolean).pop() ?? status.vaultPath;

  const clients = connectedClients(status).join(", ");
  const hint =
    current.id === "json"
      ? t("mcp.connect.json")
      : current.id === "vscode"
        ? t("mcp.connect.vscode")
        : current.id === "codex"
          ? t("mcp.connect.codex")
        : current.id === "desktop"
          ? t("mcp.connect.desktop")
          : current.id === "other"
            ? t("mcp.connect.other", { command: `${serverCommand(status.executable, installed)} mcp` })
            : null;
  const banner =
    state === "server"
      ? [
          t("mcp.status.serverOn", { port: status.server.port }),
          status.server.activity?.lastClient &&
            t("mcp.status.lastUsed", { client: status.server.activity.lastClient }),
        ]
          .filter(Boolean)
          .join(" · ")
      : state === "stdio"
        ? t("mcp.status.stdio", { client: clients })
        : state === "off"
          ? t("mcp.status.off")
          : t("mcp.status.serverOff");

  const toggleServer = () => {
    setBusy(true);
    useMcp
      .getState()
      .setServer(!status.server.running)
      .catch(report)
      .finally(() => setBusy(false));
  };

  const setAccess = (access: CliAccess) => {
    setBusy(true);
    useMcp
      .getState()
      .setAccess(access)
      .catch(report)
      .finally(() => setBusy(false));
  };

  const toggleCli = async () => {
    setBusy(true);
    try {
      if (installed) {
        await useMcp.getState().uninstall();
      } else {
        const outcome = await useMcp.getState().install();
        if (!outcome.onPath) {
          toast(t("mcp.cli.notOnPath", { dir: outcome.path.replace(/\/ornata$/, "") }));
        }
      }
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      <SettingGroup title={t("settings.agents.server")} keywords="mcp server connect 连接 服务">
        <SettingRow
          label={
            <span className="flex items-center gap-2">
              <span aria-hidden className={cx("size-2 shrink-0 rounded-full", connected ? "bg-success" : "bg-faint")} />
              <span role="status" className="min-w-0 truncate">{banner}</span>
            </span>
          }
          keywords={banner}
        >
          <Button variant="outline" size="sm" disabled={busy} onClick={toggleServer}>
            {status.server.running ? t("mcp.server.disconnect") : t("mcp.server.connect")}
          </Button>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("mcp.access.title")} hint={t("mcp.access.hint")} keywords="access permission read write 权限 读写">
        <SettingRow
          label={<span title={status.vaultPath}>{vaultName}</span>}
          hint={t(`mcp.access.${status.access}.detail` as MessageKey)}
          keywords={vaultName}
        >
          <select
            aria-label={t("mcp.access.title")}
            value={status.access}
            disabled={busy}
            onChange={(event) => setAccess(event.target.value as CliAccess)}
            className="h-8 cursor-pointer rounded-lg border border-line bg-bg px-2.5 text-[12.5px] text-ink outline-none transition-colors duration-100 hover:bg-hover focus-visible:border-ink disabled:opacity-60"
          >
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {t(`mcp.access.${level}` as MessageKey)}
              </option>
            ))}
          </select>
        </SettingRow>
      </SettingGroup>

      <SettingGroup title={t("mcp.connect.title")} hint={t("mcp.connect.detail")} keywords="claude codex cursor gemini setup 接入">
        <SettingBlock label={t("mcp.connect.title")}>
          <div role="tablist" aria-label={t("mcp.connect.title")} className="flex flex-wrap gap-1.5">
            {commands.map((command) => (
              <button
                key={command.id}
                type="button"
                role="tab"
                aria-selected={command.id === agent}
                onClick={() => setAgent(command.id)}
                className={cx(
                  "h-7 rounded-full px-3 text-[12px] font-medium transition-colors duration-100",
                  command.id === agent ? "bg-invert text-invert-ink" : "bg-sunken text-muted hover:bg-active hover:text-ink",
                )}
              >
                {command.label}
              </button>
            ))}
          </div>
          <div className="relative mt-2.5 rounded-lg bg-sunken">
            <pre className="max-h-[132px] overflow-y-auto whitespace-pre-wrap break-all px-3.5 py-3 pr-11 font-mono text-[11.5px] leading-5 text-ink">
              {current.text}
            </pre>
            <span className="absolute right-1.5 top-1.5">
              <CopyButton value={current.text} side="left" />
            </span>
          </div>
          {hint && <p className="mt-2 text-[11.5px] leading-4 text-muted">{hint}</p>}
          {!["desktop", "other", "codex"].includes(current.id) && (
            <p className="mt-2 break-all text-[11.5px] leading-4 text-muted">
              {t("mcp.connect.stdioNote")}{" "}
              <code className="font-mono text-ink">{stdioCommand(status.executable, installed)}</code>
            </p>
          )}
        </SettingBlock>
      </SettingGroup>

      <SettingGroup title={t("settings.agents.advanced")} keywords="token cli command line 令牌 命令行">
        <SettingRow label={t("mcp.token.title")} hint={t("mcp.token.detail")}>
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !status.server.token}
            onClick={() => {
              setBusy(true);
              useMcp
                .getState()
                .rotateToken()
                .then(() => toast(t("mcp.token.rotated")))
                .catch(report)
                .finally(() => setBusy(false));
            }}
          >
            {t("mcp.token.rotate")}
          </Button>
        </SettingRow>
        <SettingRow
          label={t("mcp.cli.title")}
          hint={
            <span className="break-words">
              {installed ? t("mcp.cli.installedAt", { path: status.installedAt ?? "" }) : t("mcp.cli.detail")}
            </span>
          }
        >
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void toggleCli()}>
            {installed ? t("mcp.cli.remove") : t("mcp.cli.install")}
          </Button>
        </SettingRow>
      </SettingGroup>
    </div>
  );
}
