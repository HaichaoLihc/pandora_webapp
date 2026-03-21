import { Item } from "@prisma/client";
import { randomPairSelectionStrategy } from "./random-strategy";
import { sameCategoryPairSelectionStrategy } from "./same-category-strategy";
import { ItemPair, PairSelectionStrategy } from "./types";

const pairSelectionStrategies: PairSelectionStrategy[] = [sameCategoryPairSelectionStrategy, randomPairSelectionStrategy];
const pairSelectionStrategyMap = new Map(pairSelectionStrategies.map((strategy) => [strategy.name, strategy]));

function resolveDefaultPairSelectionStrategy(): PairSelectionStrategy {
  const configuredName = process.env.PAIR_SELECTION_STRATEGY?.trim();
  if (!configuredName) {
    return sameCategoryPairSelectionStrategy;
  }

  const configured = pairSelectionStrategyMap.get(configuredName);
  if (configured) {
    return configured;
  }

  return sameCategoryPairSelectionStrategy;
}

export const defaultPairSelectionStrategy: PairSelectionStrategy = resolveDefaultPairSelectionStrategy();

export function getPairSelectionStrategy(name: string): PairSelectionStrategy | null {
  return pairSelectionStrategyMap.get(name) ?? null;
}

export function selectNextPair(
  items: Item[],
  strategy: PairSelectionStrategy = randomPairSelectionStrategy,
): ItemPair | null {
  return strategy.select(items);
}
