import { Item } from "@prisma/client";
import { randomPairSelectionStrategy } from "./random-strategy";
import { ItemPair, PairSelectionStrategy } from "./types";

export const defaultPairSelectionStrategy: PairSelectionStrategy = randomPairSelectionStrategy;

export function selectNextPair(
  items: Item[],
  strategy: PairSelectionStrategy = defaultPairSelectionStrategy,
): ItemPair | null {
  return strategy.select(items);
}
