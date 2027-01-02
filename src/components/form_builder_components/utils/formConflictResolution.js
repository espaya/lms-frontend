const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function equal(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function identityOf(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const identity = item.id ?? item.key;
  return identity == null || identity === "" ? null : String(identity);
}

function displayPath(path) {
  return path
    .replace(/^form\./, "")
    .replace(/\[(.*?)\]/g, " › $1")
    .replace(/\./g, " › ");
}

/**
 * Three-way merge of a local form, its original server baseline, and the
 * latest remote form. Changes made on only one side are preserved
 * automatically. Concurrent edits are returned as explicit decisions.
 */
export function mergeFormVersions(base, local, remote, resolutions = {}) {
  const conflicts = [];

  function mergeValue(before, mine, theirs, path) {
    if (equal(mine, before)) return structuredCloneSafe(theirs);
    if (equal(theirs, before)) return structuredCloneSafe(mine);
    if (equal(mine, theirs)) return structuredCloneSafe(mine);

    if (
      before && mine && theirs &&
      typeof before === "object" && typeof mine === "object" && typeof theirs === "object" &&
      !Array.isArray(before) && !Array.isArray(mine) && !Array.isArray(theirs)
    ) {
      const result = {};
      const keys = new Set([...Object.keys(before), ...Object.keys(mine), ...Object.keys(theirs)]);
      for (const key of keys) {
        const b = hasOwn(before, key) ? before[key] : undefined;
        const l = hasOwn(mine, key) ? mine[key] : undefined;
        const r = hasOwn(theirs, key) ? theirs[key] : undefined;
        const value = mergeValue(b, l, r, path ? `${path}.${key}` : key);
        if (value !== undefined) result[key] = value;
      }
      return result;
    }

    if (Array.isArray(before) && Array.isArray(mine) && Array.isArray(theirs)) {
      const keyed = [...before, ...mine, ...theirs].every((item) => identityOf(item) !== null);
      if (keyed) {
        const bMap = new Map(before.map((item) => [identityOf(item), item]));
        const lMap = new Map(mine.map((item) => [identityOf(item), item]));
        const rMap = new Map(theirs.map((item) => [identityOf(item), item]));
        const baseOrder = before.map(identityOf);
        const localOrder = mine.map(identityOf);
        const remoteOrder = theirs.map(identityOf);
        const commonBaseIds = new Set(baseOrder);
        const localBaseOrder = localOrder.filter((id) => commonBaseIds.has(id));
        const remoteBaseOrder = remoteOrder.filter((id) => commonBaseIds.has(id));
        const localReordered = !equal(localBaseOrder, baseOrder.filter((id) => lMap.has(id)));
        const remoteReordered = !equal(remoteBaseOrder, baseOrder.filter((id) => rMap.has(id)));
        let preferredOrder = remoteOrder;
        if (localReordered && !remoteReordered) {
          preferredOrder = localOrder;
        } else if (localReordered && remoteReordered && !equal(localBaseOrder, remoteBaseOrder)) {
          const orderPath = `${path}.$order`;
          conflicts.push({
            path: orderPath,
            label: `${displayPath(path)} › order`,
            base: baseOrder,
            local: localOrder,
            remote: remoteOrder,
          });
          preferredOrder = resolutions[orderPath] === "local" ? localOrder : remoteOrder;
        } else if (!remoteReordered && localOrder.length > remoteOrder.length) {
          preferredOrder = localOrder;
        }
        const ids = [...new Set([
          ...preferredOrder,
          ...remoteOrder,
          ...localOrder,
          ...baseOrder,
        ])];
        const merged = [];
        for (const id of ids) {
          const b = bMap.get(id);
          const l = lMap.get(id);
          const r = rMap.get(id);
          const item = mergeValue(b, l, r, `${path}[${id}]`);
          if (item !== undefined) merged.push(item);
        }
        return merged;
      }
    }

    const resolution = resolutions[path];
    conflicts.push({
      path,
      label: displayPath(path),
      base: structuredCloneSafe(before),
      local: structuredCloneSafe(mine),
      remote: structuredCloneSafe(theirs),
    });
    return structuredCloneSafe(resolution === "local" ? mine : theirs);
  }

  const merged = mergeValue(base, local, remote, "form");
  return { merged, conflicts };
}

function structuredCloneSafe(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}
