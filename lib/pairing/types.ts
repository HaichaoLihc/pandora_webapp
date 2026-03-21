import { Item } from "@prisma/client";

export type ItemPair = {
  a: Item;
  b: Item;
};

export interface PairSelectionStrategy {
  name: string;
  select(items: Item[]): ItemPair | null;
}
