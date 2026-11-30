export const DEFAULT_STATUS_PCT = Object.freeze({
  done: 100,
  in_progress: 50,
  open: 0,
  standby: 0
});

export function rollTree(root, statusPct = DEFAULT_STATUS_PCT) {
  if (!root || typeof root !== "object" || !root.id) {
    throw new TypeError("A programme tree root with an id is required.");
  }
  const byId = Object.create(null);
  const parent = Object.create(null);

  function visit(node) {
    if (!node || typeof node !== "object" || !node.id) {
      throw new TypeError("Every programme node needs an id.");
    }
    if (byId[node.id]) throw new Error("Duplicate programme node id: " + node.id);
    byId[node.id] = node;

    const children = Array.isArray(node.children) ? node.children : [];
    if (!children.length) {
      const pct = statusPct[node.status] ?? 0;
      node.pct = Math.max(0, Math.min(100, Number(pct) || 0));
      node.done = node.status === "done" ? 1 : 0;
      node.total = 1;
      node.childCount = 0;
      return node;
    }

    let totalWeight = 0;
    let weightedProgress = 0;
    let done = 0;
    let total = 0;
    for (const child of children) {
      parent[child.id] = node.id;
      visit(child);
      const candidate = Number(child.weight);
      const weight = Number.isFinite(candidate) && candidate > 0 ? candidate : 1;
      totalWeight += weight;
      weightedProgress += child.pct * weight;
      done += child.done;
      total += child.total;
    }
    node.pct = totalWeight ? weightedProgress / totalWeight : 0;
    node.done = done;
    node.total = total;
    node.childCount = children.length;
    return node;
  }

  visit(root);
  return { root, byId, parent };
}

export function snapshotPercent(root) {
  const values = Object.create(null);
  function visit(node) {
    values[node.id] = Number((Number(node.pct) || 0).toFixed(2));
    for (const child of (node.children || [])) visit(child);
  }
  visit(root);
  return values;
}
