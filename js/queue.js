/** Pure feed-queue rules. No DOM, no storage. */

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function scoreIdea(idea, scores) {
  const base = scores[idea.topic] || 0;
  return base + (hashString(idea.id) % 100) / 100;
}

export function seededOrder(list, seedStr) {
  const arr = list.slice();
  let seed = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function matches(idea, filter) {
  if (!filter || filter === "foryou" || filter === "all") return true;
  return idea.topic === filter;
}

/**
 * Build the swipe queue.
 * Today's newly opened ideas stay in front so a reload can revisit them.
 * Fresh ideas are capped by the remaining daily allowance.
 * A limit card appears when more new ideas exist than the allowance.
 * An end card appears when this filter has nothing new left in the library.
 */
export function buildQueue({ ideas, seen, todayIds, filter, scores, seed, freeDaily }) {
  const seenSet = seen instanceof Set ? seen : new Set(Object.keys(seen || {}));
  const today = (todayIds || []).map((id) => ideas.find((idea) => idea.id === id)).filter(Boolean);
  const todayMatched = today.filter((idea) => matches(idea, filter));
  let unseen = ideas.filter((idea) => !seenSet.has(idea.id) && matches(idea, filter));
  if (filter === "foryou" || !filter) {
    unseen.sort((a, b) => scoreIdea(b, scores || {}) - scoreIdea(a, scores || {}));
  } else {
    unseen = seededOrder(unseen, `${seed}:${filter}`);
  }
  const usedToday = (todayIds || []).length;
  const room = Math.max(0, freeDaily - usedToday);
  const fresh = unseen.slice(0, room);
  const items = [];
  const used = new Set();
  for (const idea of [...todayMatched, ...fresh]) {
    if (used.has(idea.id)) continue;
    used.add(idea.id);
    items.push({ kind: "idea", id: idea.id });
  }
  const moreBeyondCap = unseen.length > fresh.length;
  if (moreBeyondCap) items.push({ kind: "limit" });
  else if (unseen.length === 0) items.push({ kind: "end", filter: filter || "foryou" });
  if (!items.length) items.push({ kind: "end", filter: filter || "foryou" });
  return items;
}

export function startIndex(items, seen) {
  const seenSet = seen instanceof Set ? seen : new Set(Object.keys(seen || {}));
  const index = items.findIndex((item) => item.kind === "idea" && !seenSet.has(item.id));
  if (index >= 0) return index;
  return Math.max(0, items.length - 1);
}
