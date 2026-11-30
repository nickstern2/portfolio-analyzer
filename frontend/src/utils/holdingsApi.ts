import type {
  BulkHoldingImportResult,
  Holding,
  HoldingInput,
} from "../types/holding";
import type { AllocationTarget } from "../types/allocationTarget";
import type { FundCatalogEntry } from "../types/fundCatalog";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5258";

export class HoldingsApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HoldingsApiError";
    this.status = status;
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new HoldingsApiError(
      "Could not connect to the API. Make sure the backend is running.",
      0,
    );
  }

  if (!response.ok) {
    const body = await response.text();
    let message: string;

    try {
      const problem = JSON.parse(body) as {
        detail?: string;
        title?: string;
      };
      message = problem.detail ?? problem.title ?? body;
    } catch {
      message = body;
    }

    throw new HoldingsApiError(
      message || `The API request failed (${response.status}).`,
      response.status,
    );
  }

  return response;
}

function jsonRequest(method: "POST" | "PUT", body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export async function getHoldings(): Promise<Holding[]> {
  const response = await request("/api/holdings");
  return (await response.json()) as Holding[];
}

export async function getFundCatalog(): Promise<FundCatalogEntry[]> {
  const response = await request("/api/fund-catalog");
  return (await response.json()) as FundCatalogEntry[];
}

export async function getAllocationTargets(): Promise<AllocationTarget[]> {
  const response = await request("/api/allocation-targets");
  return (await response.json()) as AllocationTarget[];
}

export async function saveAllocationTargets(
  targets: AllocationTarget[],
): Promise<AllocationTarget[]> {
  const response = await request(
    "/api/allocation-targets",
    jsonRequest("PUT", targets),
  );
  return (await response.json()) as AllocationTarget[];
}

export async function createHolding(
  holding: HoldingInput,
): Promise<Holding> {
  const response = await request(
    "/api/holdings",
    jsonRequest("POST", holding),
  );
  return (await response.json()) as Holding;
}

export async function importHoldings(
  holdings: HoldingInput[],
): Promise<Holding[]> {
  const response = await request(
    "/api/holdings/import",
    jsonRequest("POST", holdings),
  );
  return (await response.json()) as Holding[];
}

export async function bulkImportHoldings(
  holdings: HoldingInput[],
): Promise<BulkHoldingImportResult> {
  const response = await request(
    "/api/holdings/bulk-import",
    jsonRequest("POST", holdings),
  );
  return (await response.json()) as BulkHoldingImportResult;
}

export async function updateHolding(
  holding: Holding,
): Promise<Holding> {
  const response = await request(
    `/api/holdings/${encodeURIComponent(holding.id)}`,
    jsonRequest("PUT", {
      ticker: holding.ticker,
      name: holding.name,
      value: holding.value,
    }),
  );
  return (await response.json()) as Holding;
}

export async function deleteHolding(id: string): Promise<void> {
  await request(`/api/holdings/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
