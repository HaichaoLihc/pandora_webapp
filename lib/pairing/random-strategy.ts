import { Item } from "@prisma/client";
import { ItemPair, PairSelectionStrategy } from "./types";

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

export const randomPairSelectionStrategy: PairSelectionStrategy = {
  name: "random-v1",
  select(items: Item[]): ItemPair | null {
    const indices = pickDistinctIndices(items.length);
    if (!indices) {
      return null;
    }

    return buildPair(items, indices[0], indices[1]);
  },
};
