// The app's anonymous usage counts from the download Worker's `ornata_usage` dataset
// (workers/download-stats/src/usage.ts, sent by src-tauri/src/usage_report.rs). Usage:
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... bun scripts/usage-stats.js [days]
// The token needs "Account Analytics: Read".
// Columns written by the Worker: blob1 event, blob2 day the counts are for, blob3 app version,
// blob4 system, blob5 country, blob6 device (one-day hash of the day it was sent); double1 count.
// Events: app_open and the UI features in usage::FEATURES, tool:<name> (MCP), client:<name>
// (the MCP client), cli:<command>, and setting:<key>=<value> (one per report).

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
const days = Math.max(1, Math.min(90, Number(process.argv[2]) || 14));
if (!account || !token) {
  console.error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Account Analytics: Read).");
  process.exit(1);
}

async function sql(query) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: query,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${text}`);
  return JSON.parse(text).data ?? [];
}

const since = `timestamp > NOW() - INTERVAL '${days}' DAY`;
const section = (title, rows) => {
  console.log(`\n${title}`);
  if (rows.length === 0) return console.log("  (no data yet)");
  console.table(rows);
};
// One report per device and day, so reports with app_open = devices that used the app that day.
const events = (prefix, label) =>
  sql(`
    SELECT replaceOne(blob1, '${prefix}', '') AS ${label}, SUM(_sample_interval * double1) AS uses,
           SUM(_sample_interval) AS device_days
    FROM ornata_usage WHERE ${since} AND startsWith(blob1, '${prefix}')
    GROUP BY ${label} ORDER BY uses DESC LIMIT 40 FORMAT JSON`);

section(
  `Devices that used the app, per day (last ${days} days)`,
  await sql(`
    SELECT blob2 AS day, SUM(_sample_interval) AS devices, SUM(_sample_interval * double1) AS launches
    FROM ornata_usage WHERE ${since} AND blob1 = 'app_open'
    GROUP BY day ORDER BY day DESC FORMAT JSON`),
);
section(
  "App features (uses, and device-days that used it)",
  await sql(`
    SELECT blob1 AS feature, SUM(_sample_interval * double1) AS uses, SUM(_sample_interval) AS device_days
    FROM ornata_usage WHERE ${since} AND NOT startsWith(blob1, 'tool:') AND NOT startsWith(blob1, 'client:')
      AND NOT startsWith(blob1, 'cli:') AND NOT startsWith(blob1, 'setting:')
    GROUP BY feature ORDER BY uses DESC FORMAT JSON`),
);
section("Agent tools (MCP)", await events("tool:", "tool"));
section("Agent clients (MCP)", await events("client:", "client"));
section("Command line", await events("cli:", "command"));
section(
  "Settings (share of device-days)",
  await sql(`
    SELECT replaceOne(blob1, 'setting:', '') AS setting, SUM(_sample_interval) AS device_days
    FROM ornata_usage WHERE ${since} AND startsWith(blob1, 'setting:')
    GROUP BY setting ORDER BY setting FORMAT JSON`),
);
section(
  "Versions and systems (device-days)",
  await sql(`
    SELECT blob3 AS version, blob4 AS system, SUM(_sample_interval) AS device_days
    FROM ornata_usage WHERE ${since} AND blob1 = 'app_open'
    GROUP BY version, system ORDER BY version DESC LIMIT 20 FORMAT JSON`),
);
