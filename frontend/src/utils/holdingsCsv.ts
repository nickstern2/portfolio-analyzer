import Papa from "papaparse";
import type { Holding } from "../types/holding";

export interface CsvHoldingPreviewRow {
  rowNumber: number;
  ticker: string;
  name: string;
  value: number | null;
  existing: boolean;
  error: string | null;
}

export interface CsvHoldingsPreview {
  rows: CsvHoldingPreviewRow[];
  error: string | null;
}

const amountPattern =
  /^\$?(?:(?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.\d{1,2})?$/;

export function parseHoldingsCsv(
  contents: string,
  existingHoldings: Holding[],
): CsvHoldingsPreview {
  const parsed = Papa.parse<Record<string, string>>(
    contents.replace(/^\uFEFF/, ""),
    {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim().toLowerCase(),
    },
  );

  if (parsed.errors.length > 0) {
    const firstError = parsed.errors[0];
    return {
      rows: [],
      error: `Could not parse the CSV near row ${(firstError.row ?? 0) + 2}: ${firstError.message}`,
    };
  }

  const headers = parsed.meta.fields ?? [];
  const missingHeaders = ["ticker", "name", "value"].filter(
    (header) => !headers.includes(header),
  );
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      error: `Missing required column${missingHeaders.length > 1 ? "s" : ""}: ${missingHeaders.join(", ")}.`,
    };
  }

  const existingTickers = new Set(
    existingHoldings.map((holding) => holding.ticker.trim().toUpperCase()),
  );
  const records = parsed.data
    .map((record, index) => ({ record, rowNumber: index + 2 }))
    .filter(({ record }) =>
      Object.values(record).some((value) => value?.trim().length > 0),
    );

  if (records.length === 0) {
    return { rows: [], error: "The CSV does not contain any holding rows." };
  }

  const rows = records.map(({ record, rowNumber }) => {
    const ticker = (record.ticker ?? "").trim().toUpperCase();
    const name = (record.name ?? "").trim();
    const rawValue = (record.value ?? "").trim();
    const errors: string[] = [];

    if (!ticker) {
      errors.push("Ticker is required.");
    } else if (ticker.length > 20) {
      errors.push("Ticker must be 20 characters or fewer.");
    }

    if (!name) {
      errors.push("Name is required.");
    } else if (name.length > 120) {
      errors.push("Name must be 120 characters or fewer.");
    }

    if (!amountPattern.test(rawValue)) {
      errors.push("Value must be a non-negative amount with up to 2 decimals.");
    }

    const numericValue = amountPattern.test(rawValue)
      ? Number(rawValue.replace(/[$,]/g, ""))
      : null;
    if (numericValue !== null && !Number.isFinite(numericValue)) {
      errors.push("Value is too large.");
    }

    return {
      rowNumber,
      ticker,
      name,
      value: numericValue,
      existing: existingTickers.has(ticker),
      error: errors.length > 0 ? errors.join(" ") : null,
    };
  });

  const rowsByTicker = new Map<string, CsvHoldingPreviewRow[]>();
  for (const row of rows) {
    if (!row.ticker) {
      continue;
    }

    const matchingRows = rowsByTicker.get(row.ticker) ?? [];
    matchingRows.push(row);
    rowsByTicker.set(row.ticker, matchingRows);
  }

  for (const [ticker, matchingRows] of rowsByTicker) {
    if (matchingRows.length > 1) {
      for (const row of matchingRows) {
        row.error = [
          row.error,
          `Ticker '${ticker}' appears more than once in the CSV.`,
        ]
          .filter(Boolean)
          .join(" ");
      }
    }
  }

  return { rows, error: null };
}
