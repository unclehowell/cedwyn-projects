import test from "node:test";
import assert from "node:assert/strict";
import { statusFromIssue, issueRefForTask, generateProjectTree, updatePeriods } from "./build.mjs";

test("GitHub issue status is mapped from state and labels", () => {
  assert.equal(statusFromIssue({ state: "closed", labels: [] }), "done");
  assert.equal(statusFromIssue({ state: "open", labels: [{ name: "in-progress" }] }), "in_progress");
  assert.equal(statusFromIssue({ state: "open", labels: [{ name: "waiting" }] }), "standby");
  assert.equal(statusFromIssue({ state: "open", labels: [] }), "open");
  assert.equal(statusFromIssue(null), "open");
});

test("month-end appends one immutable snapshot and leaves the current quarter live", () => {
  const prior = {
    quarterly: [{ id: "2026-Q4", label: "Q4 2026", live: true }],
    monthly: [
      { id: "2026-10", label: "Oct 2026", snapshot: { programme: 16.5 } },
      { id: "2026-11", label: "Nov 2026", live: true }
    ]
  };
  const first = updatePeriods(prior, { programme: 41, A: 50 }, new Date("2026-11-30T23:30:00Z"));
  assert.deepEqual(first.monthly.find(p => p.id === "2026-10").snapshot, { programme: 16.5 });
  assert.deepEqual(first.monthly.find(p => p.id === "2026-11").snapshot, { programme: 41, A: 50 });
  assert.equal(first.monthly.find(p => p.id === "2026-11").live, undefined);
  assert.equal(first.quarterly.find(p => p.id === "2026-Q4").live, true);

  const second = updatePeriods(first, { programme: 99 }, new Date("2026-11-30T23:59:00Z"));
  assert.deepEqual(second.monthly.find(p => p.id === "2026-11").snapshot, { programme: 41, A: 50 });
});

test("a new month retires a stale live marker without inventing its missing snapshot", () => {
  const prior = { quarterly: [], monthly: [{ id: "2026-11", label: "Nov 2026", live: true }] };
  const next = updatePeriods(prior, { programme: 30 }, new Date("2026-12-01T01:00:00Z"));
  assert.equal(next.monthly.find(p => p.id === "2026-11").live, undefined);
  assert.equal(next.monthly.find(p => p.id === "2026-11").snapshot_pending, true);
  assert.equal(next.monthly.find(p => p.id === "2026-12").live, true);
});

test("task references resolve only to known GitHub repositories", () => {
  assert.deepEqual(issueRefForTask({
    id: "gh:w3d#18",
    title: "Wales 3D engine",
    url: "https://github.com/unclehowell/cedwyn-wales-3d/issues/18"
  }), { repository: "unclehowell/cedwyn-wales-3d", number: 18 });
  assert.equal(issueRefForTask({ id: "no-ref", url: "https://example.com/" }), null);
});

test("generator refreshes task status and emits one rolled-up public data object", async () => {
  const register = {
    status_pct: { done: 100, in_progress: 50, open: 0, standby: 0 },
    tree: {
      id: "programme", level: "programme", title: "Programme", children: [{
        id: "A", level: "project", title: "Old title", children: [{
          id: "A1", level: "subproject", title: "Gate (old)", children: [{
            id: "M1", level: "milestone", title: "Milestone", children: [{
              id: "WP1", level: "workpackage", title: "Package", children: [
                {
                  id: "gh:w3d#18", level: "task", title: "Wales world",
                  status: "open",
                  url: "https://github.com/unclehowell/cedwyn-wales-3d/issues/18"
                }
              ]
            }]
          }]
        }]
      }]
    },
    periods: {
      quarterly: [{ id: "2026-Q4", label: "Q4 2026", live: true }],
      monthly: [{ id: "2026-11", label: "Nov 2026", live: true }]
    }
  };
  const programme = {
    version: "2.4.0",
    date: "2026-11-03",
    projects: [{
      id: "A", name: "Wales research", band: "33%+",
      spin_offs: [{ id: "A1", name: "Case reopening gate" }]
    }]
  };
  const hubspot = {
    snapshot_utc: "2026-10-30T00:41Z",
    counts: { total: 2065, completed: 1121, completed_pct: 54 }
  };
  let requested = "";
  const result = await generateProjectTree({
    now: new Date("2026-11-30T23:30:00Z"),
    register, programme, hubspot,
    fetchImpl: async url => {
      requested = String(url);
      return {
        ok: true,
        json: async () => ({ state: "closed", labels: [] })
      };
    },
    token: ""
  });
  const project = result.tree.children[0];
  const task = project.children[0].children[0].children[0].children[0];
  assert.match(requested, /cedwyn-wales-3d\/issues\/18$/);
  assert.equal(project.title, "Wales research");
  assert.equal(project.children[0].title, "Case reopening gate");
  assert.equal(task.status, "done");
  assert.equal(task.status_source, "github-issue");
  assert.equal(result.tree.pct, 100);
  assert.equal(result.sources.github.refreshed, 1);
  assert.equal(result.sources.hubspot.counts.total, 2065);
  assert.ok(result.periods.monthly.find(p => p.id === "2026-11").snapshot);
});

test("issue API failure retains the source register status and records a stale count", async () => {
  const result = await generateProjectTree({
    now: new Date("2026-11-29T12:00:00Z"),
    register: {
      tree: {
        id: "programme", children: [{
          id: "B", level: "project", children: [{
            id: "WP", level: "workpackage", children: [{
              id: "gh:w3d#18", level: "task", status: "in_progress",
              url: "https://github.com/unclehowell/cedwyn-wales-3d/issues/18"
            }]
          }]
        }]
      },
      periods: { quarterly: [], monthly: [] }
    },
    programme: { version: "test", date: "2026-11-03", projects: [] },
    hubspot: { snapshot_utc: null, counts: {} },
    fetchImpl: async () => ({ ok: false, status: 503 }),
    token: ""
  });
  const task = result.tree.children[0].children[0].children[0];
  assert.equal(task.status, "in_progress");
  assert.equal(task.status_source, "work-register-cache");
  assert.equal(result.sources.github.stale, 1);
});
