import test from "node:test";
import assert from "node:assert/strict";
import { rollTree, snapshotPercent } from "./rollup.mjs";

test("parent percentages are weighted child roll-ups and counts include descendant tasks", () => {
  const tree = {
    id: "programme", level: "programme", children: [
      { id: "A", level: "project", weight: 2, children: [
        { id: "A-done", level: "task", status: "done" }
      ] },
      { id: "B", level: "project", children: [
        { id: "B-progress", level: "task", status: "in_progress" },
        { id: "B-open", level: "task", status: "open" }
      ] }
    ]
  };
  const result = rollTree(tree);
  assert.equal(result.byId.A.pct, 100);
  assert.equal(result.byId.B.pct, 25);
  assert.equal(result.root.pct, 75);
  assert.equal(result.root.done, 1);
  assert.equal(result.root.total, 3);
  assert.equal(result.root.childCount, 2);
  assert.deepEqual(snapshotPercent(result.root), {
    programme: 75, A: 100, "A-done": 100, B: 25, "B-progress": 50, "B-open": 0
  });
});

test("missing or non-positive child weights default to one", () => {
  const tree = {
    id: "root", children: [
      { id: "a", weight: 0, children: [{ id: "a1", status: "done" }] },
      { id: "b", weight: 1, children: [{ id: "b1", status: "open" }] }
    ]
  };
  rollTree(tree);
  assert.equal(tree.pct, 50);
});

test("duplicate node identifiers fail the build", () => {
  assert.throws(() => rollTree({
    id: "root", children: [{ id: "same" }, { id: "same" }]
  }), /Duplicate programme node id/);
});
