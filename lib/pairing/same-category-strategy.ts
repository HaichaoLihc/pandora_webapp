import { Item } from "@prisma/client";
import { ItemPair, PairSelectionStrategy } from "./types";

function normalizeCategory(category: string | null): string | null {
  if (!category) {
    return null;
  }

  const trimmed = category.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.toLowerCase();
}

function pickDistinctIndices(length: number): [number, number] | null {
  if (length < 2) {
    return null;
  }

  const first = Math.floor(Math.random() * length);
  let second = Math.floor(Math.random() * (length - 1));
  if (second >= first) {
    second += 1;
  }

  return [first, second];
}

function buildPair(items: Item[], firstIndex: number, secondIndex: number): ItemPair {
  const first = items[firstIndex];
  const second = items[secondIndex];
  return Math.random() < 0.5 ? { a: first, b: second } : { a: second, b: first };
}

export const sameCategoryPairSelectionStrategy: PairSelectionStrategy = {
  name: "same-category-random-v1",
  select(items: Item[]): ItemPair | null {
    const buckets = new Map<string, Item[]>();

    for (const item of items) {
      const key = normalizeCategory(item.category);
      if (!key) {
        continue;
      }

      const existing = buckets.get(key);
      if (existing) {
        existing.push(item);
      } else {
        buckets.set(key, [item]);
      }
    }

    const eligibleBuckets = Array.from(buckets.values()).filter((bucket) => bucket.length >= 2);
    if (eligibleBuckets.length === 0) {
      return null;
    }

    const bucket = eligibleBuckets[Math.floor(Math.random() * eligibleBuckets.length)];
    const indices = pickDistinctIndices(bucket.length);
    if (!indices) {
      return null;
    }

    return buildPair(bucket, indices[0], indices[1]);
  },
};
