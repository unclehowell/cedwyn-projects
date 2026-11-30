import test from "node:test";
import assert from "node:assert/strict";
import { statusFromIssue, updatePeriods } from "./build.mjs";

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
