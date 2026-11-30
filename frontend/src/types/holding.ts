import type { FundCatalogEntry } from "./fundCatalog";

export interface Holding {
  id: string;
  ticker: string;
  name: string;
  value: number;
  fundInfo?: FundCatalogEntry | null;
}

export type HoldingInput = Pick<Holding, "ticker" | "name" | "value">;

export interface BulkHoldingImportResult {
  createdCount: number;
  updatedCount: number;
  holdings: Holding[];
}
