import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rollTree, snapshotPercent, DEFAULT_STATUS_PCT } from "./rollup.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECTS_DIR = path.resolve(HERE, "..");
const PUBLIC_DIR = path.join(PROJECTS_DIR, "public");
const REGISTER_PATH = path.join(HERE, "work-register.json");
const PROGRAMME_PATH = path.join(PUBLIC_DIR, "data", "programme.json");
const HUBSPOT_PATH = path.join(PUBLIC_DIR, "data", "hubspot-snapshot.json");
const TEMPLATE_PATH = path.join(HERE, "index.html");
const ROLLUP_PATH = path.join(HERE, "rollup.mjs");
const DATA_PATH = path.join(PUBLIC_DIR, "data", "projects-tree.json");

const REPO_ALIASES = Object.freeze({
  bfe: "unclehowell/bucklerfamily-estate",
  w3d: "unclehowell/cedwyn-wales-3d",
  a3d: "unclehowell/cedwyn-argentina-3d",
  ebooks: "unclehowell/cedwyn-ebooks"
});
const REPORT_INDEX = "https://bucklerfamily.estate/projects/highlight-reports/";

export function statusFromIssue(issue) {
  if (!issue) return "open";
  if (issue.state === "closed") return "done";
  const labels = (issue.labels || []).map(label =>
    String(typeof label === "string" ? label : label?.name || "").trim().toLowerCase()
  );
  if (labels.some(label => /(^|[-_\s:])(blocked|waiting|standby|on hold)([-_\s:]|$)/.test(label))) {
    return "standby";
  }
  if (labels.some(label => /(^|[-_\s:])(in[\s_-]?progress|doing|active)([-_\s:]|$)/.test(label))) {
    return "in_progress";
  }
  return "open";
}

export function issueRefForTask(task) {
  const url = typeof task.url === "string" ? task.url : "";
  const urlMatch = /^https:\/\/github\.com\/(unclehowell\/[A-Za-z0-9._-]+)\/(?:issues|pull)\/(\d+)(?:[/?#].*)?$/.exec(url);
  if (urlMatch) return { repository: urlMatch[1], number: Number(urlMatch[2]) };

  const idMatch = /^gh:([a-z0-9_-]+)#(\d+)$/.exec(String(task.id || ""));
  if (!idMatch || !REPO_ALIASES[idMatch[1]]) return null;
  return { repository: REPO_ALIASES[idMatch[1]], number: Number(idMatch[2]) };
}

export function updatePeriods(previous, currentSnapshot, now = new Date()) {
  const periods = JSON.parse(JSON.stringify(previous || { quarterly: [], monthly: [] }));
  periods.quarterly ||= [];
  periods.monthly ||= [];
  const date = new Date(now);
  if (Number.isNaN(date.getTime())) throw new TypeError("A valid snapshot date is required.");

  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const monthId = year + "-" + String(month + 1).padStart(2, "0");
  const quarterNumber = Math.floor(month / 3) + 1;
  const quarterId = year + "-Q" + quarterNumber;
  const isMonthEnd = date.getUTCDate() === new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const isQuarterEnd = isMonthEnd && month % 3 === 2;
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
  const quarterLabel = "Q" + quarterNumber + " " + year;

  function updateList(list, id, label, isEnd) {
    // Retire an old live pointer without manufacturing a past-period snapshot.
    for (const item of list) {
      if (item.live && item.id !== id) {
        delete item.live;
        item.snapshot_pending = true;
      }
    }
    let item = list.find(entry => entry.id === id);
    if (!item) {
      item = { id, label, report: REPORT_INDEX };
      list.push(item);
    }
    item.label ||= label;
    item.report ||= REPORT_INDEX;
    if (isEnd) {
      // A stored period snapshot is immutable; one period receives at most one snapshot.
      if (!item.snapshot) {
        item.snapshot = { ...currentSnapshot };
        delete item.live;
        delete item.snapshot_pending;
      }
    } else if (!item.snapshot) {
      item.live = true;
      delete item.snapshot_pending;
    }
    return item;
  }

  updateList(periods.quarterly, quarterId, quarterLabel, isQuarterEnd);
  updateList(periods.monthly, monthId, monthLabel, isMonthEnd);
  return periods;
}

function applyProgrammeNames(tree, programme) {
  const projects = Array.isArray(programme.projects) ? programme.projects : [];
  const byId = new Map(projects.map(project => [String(project.id), project]));
  for (const node of (tree.children || [])) {
    const source = byId.get(String(node.id));
    if (!source) continue;
    node.title = source.name || node.title;
    if (source.band) node.band = source.band;
    const spinOffs = new Map((source.spin_offs || []).map(item => [String(item.id), item]));
    for (const child of (node.children || [])) {
      const spin = spinOffs.get(String(child.id));
      if (spin) child.title = spin.name || child.title;
    }
  }
}

async function refreshIssueTask(task, { fetchImpl, now, token, stats }) {
  const ref = issueRefForTask(task);
  if (!ref) {
    task.status_source ||= "work-register";
    return;
  }
  stats.issueRefs += 1;
  const url = "https://api.github.com/repos/" + ref.repository + "/issues/" + ref.number;
  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "Cedwyn-Projects-Gauge-Build"
  };
  if (token) headers.authorization = "Bearer " + token;
  try {
    const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(9000) });
    if (!response || !response.ok) throw new Error("GitHub issue status request failed");
    const issue = await response.json();
    task.status = statusFromIssue(issue);
    task.issue_state = issue.state || "open";
    task.status_source = "github-issue";
    task.status_checked_utc = now.toISOString();
    stats.refreshed += 1;
  } catch {
    // Keep the last work-register value and make the fallback visible in source metadata.
    task.status ||= "open";
    task.status_source = "work-register-cache";
    stats.stale += 1;
  }
}

function walkTasks(node, out = []) {
  if (Array.isArray(node.children) && node.children.length) {
    for (const child of node.children) walkTasks(child, out);
  } else if (node.level === "task" || node.id?.startsWith("gh:")) {
    out.push(node);
  }
  return out;
}

export async function generateProjectTree({
  now = new Date(),
  fetchImpl = globalThis.fetch,
  register: inputRegister,
  programme: inputProgramme,
  hubspot: inputHubspot,
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ""
} = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required.");
  const [register, programme, hubspot] = await Promise.all([
    inputRegister || fs.readFile(REGISTER_PATH, "utf8").then(JSON.parse),
    inputProgramme || fs.readFile(PROGRAMME_PATH, "utf8").then(JSON.parse),
    inputHubspot || fs.readFile(HUBSPOT_PATH, "utf8").then(JSON.parse)
  ]);
  const tree = JSON.parse(JSON.stringify(register.tree));
  tree.level ||= "programme";
  applyProgrammeNames(tree, programme);

  const stats = { issueRefs: 0, refreshed: 0, stale: 0 };
  const tasks = walkTasks(tree);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(5, tasks.length) }, async () => {
    while (cursor < tasks.length) {
      const task = tasks[cursor++];
      await refreshIssueTask(task, { fetchImpl, now: new Date(now), token, stats });
    }
  });
  await Promise.all(workers);

  // A1's gate state is taken from the programme register rather than inferred from task volume.
  const projectA = (programme.projects || []).find(project => String(project.id) === "A");
  const gate = (projectA?.spin_offs || []).find(item => String(item.id) === "A1");
  if (gate) {
    const a1 = (tree.children || []).flatMap(node => node.children || []).find(node => String(node.id) === "A1");
    if (a1) a1.programme_state = gate.state || "";
  }

  const statusPct = { ...DEFAULT_STATUS_PCT, ...(register.status_pct || {}) };
  rollTree(tree, statusPct);
  const periods = updatePeriods(register.periods, snapshotPercent(tree), now);
  const hubCounts = hubspot.counts || {};
  const output = {
    schema: "cedwyn-projects-tree/1.0",
    generated: new Date(now).toISOString(),
    status_pct: statusPct,
    sources: {
      programme: { version: programme.version || null, date: programme.date || null },
      hubspot: {
        snapshot_utc: hubspot.snapshot_utc || null,
        counts: {
          total: Number(hubCounts.total || 0),
          completed: Number(hubCounts.completed || 0),
          completed_pct: Number(hubCounts.completed_pct || 0)
        },
        note: "Aggregate snapshot only; it is not a live per-task status feed."
      },
      github: {
        checked_at: new Date(now).toISOString(),
        issue_refs: stats.issueRefs,
        refreshed: stats.refreshed,
        stale: stats.stale
      }
    },
    tree,
    periods
  };
  return output;
}

export async function buildProjectGauges(options = {}) {
  const data = await generateProjectTree(options);
  await fs.mkdir(path.join(PUBLIC_DIR, "data"), { recursive: true });
  await Promise.all([
    fs.copyFile(TEMPLATE_PATH, path.join(PUBLIC_DIR, "index.html")),
    fs.copyFile(ROLLUP_PATH, path.join(PUBLIC_DIR, "rollup.mjs")),
    fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2) + "\n", "utf8")
  ]);
  return {
    output: "projects/public/index.html",
    data: "projects/public/data/projects-tree.json",
    issueRefs: data.sources.github.issue_refs,
    refreshed: data.sources.github.refreshed,
    stale: data.sources.github.stale,
    generated: data.generated
  };
}
