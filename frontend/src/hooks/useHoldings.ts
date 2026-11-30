import { useCallback, useEffect, useRef, useState } from "react";
import { loadHoldingsFromStorage } from "../utils/holdingsStorage";
import {
  createHolding as createHoldingRequest,
  bulkImportHoldings as bulkImportHoldingsRequest,
  deleteHolding as deleteHoldingRequest,
  getHoldings,
  HoldingsApiError,
  importHoldings,
  updateHolding as updateHoldingRequest,
} from "../utils/holdingsApi";
import type {
  BulkHoldingImportResult,
  Holding,
  HoldingInput,
} from "../types/holding";

const API_MIGRATION_KEY = "portfolio-analyzer-api-migration-v1";

interface HoldingsState {
  holdings: Holding[];
  isLoading: boolean;
  hasLoaded: boolean;
  loadError: string | null;
  mutationError: string | null;
  storageWarning: string | null;
}

const initialState: HoldingsState = {
  holdings: [],
  isLoading: true,
  hasLoaded: false,
  loadError: null,
  mutationError: null,
  storageWarning: null,
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred while saving holdings.";
}

export function useHoldings() {
  const [portfolio, setPortfolio] = useState(initialState);
  const loadRequest = useRef<Promise<void> | null>(null);

  const loadFromApi = useCallback(async () => {
    setPortfolio((current) => ({
      ...current,
      isLoading: true,
      loadError: null,
    }));

    try {
      let holdings = await getHoldings();
      let storageWarning: string | null = null;
      let migrationComplete = false;

      try {
        migrationComplete =
          window.localStorage.getItem(API_MIGRATION_KEY) === "complete";
      } catch (error) {
        console.error("Unable to read the portfolio migration marker.", error);
        storageWarning =
          "The browser could not check the saved-data migration status.";
        migrationComplete = true;
      }

      if (holdings.length > 0) {
        migrationComplete = true;
      } else if (!migrationComplete) {
        const legacyPortfolio = loadHoldingsFromStorage();
        storageWarning = legacyPortfolio.storageError;

        if (!legacyPortfolio.storageError) {
          if (legacyPortfolio.holdings.length) {
            try {
              holdings = await importHoldings(
                legacyPortfolio.holdings.map(({ ticker, name, value }) => ({
                  ticker,
                  name,
                  value,
                })),
              );
            } catch (error) {
              if (
                error instanceof HoldingsApiError &&
                error.status === 409
              ) {
                holdings = await getHoldings();
              } else {
                throw error;
              }
            }
          }

          migrationComplete = true;
        }
      }

      if (migrationComplete) {
        try {
          window.localStorage.setItem(API_MIGRATION_KEY, "complete");
        } catch (error) {
          console.error("Unable to save the portfolio migration marker.", error);
          storageWarning ??=
            "The browser could not save the data-migration status.";
        }
      }

      setPortfolio({
        holdings,
        isLoading: false,
        hasLoaded: true,
        loadError: null,
        mutationError: null,
        storageWarning,
      });
    } catch (error) {
      console.error("Unable to load holdings from the API.", error);
      setPortfolio((current) => ({
        ...current,
        isLoading: false,
        loadError: getErrorMessage(error),
      }));
    }
  }, []);

  const reload = useCallback(() => {
    if (loadRequest.current) {
      return loadRequest.current;
    }

    const request = loadFromApi();
    loadRequest.current = request;
    void request.finally(() => {
      if (loadRequest.current === request) {
        loadRequest.current = null;
      }
    });
    return request;
  }, [loadFromApi]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addHolding = async (holding: HoldingInput) => {
    setPortfolio((current) => ({ ...current, mutationError: null }));

    try {
      const createdHolding = await createHoldingRequest(holding);
      setPortfolio((current) => ({
        ...current,
        holdings: [...current.holdings, createdHolding],
      }));
    } catch (error) {
      setPortfolio((current) => ({
        ...current,
        mutationError: getErrorMessage(error),
      }));
      throw error;
    }
  };

  const updateHolding = async (holding: Holding) => {
    setPortfolio((current) => ({ ...current, mutationError: null }));

    try {
      const updatedHolding = await updateHoldingRequest(holding);
      setPortfolio((current) => {
        const holdings = current.holdings.map((currentHolding) =>
          currentHolding.id === updatedHolding.id
            ? updatedHolding
            : currentHolding,
        );
        return {
          ...current,
          holdings,
        };
      });
    } catch (error) {
      setPortfolio((current) => ({
        ...current,
        mutationError: getErrorMessage(error),
      }));
      throw error;
    }
  };

  const bulkImport = async (
    imports: HoldingInput[],
  ): Promise<BulkHoldingImportResult> => {
    setPortfolio((current) => ({ ...current, mutationError: null }));

    try {
      const result = await bulkImportHoldingsRequest(imports);
      setPortfolio((current) => {
        const holdings = [...current.holdings];
        for (const importedHolding of result.holdings) {
          const existingIndex = holdings.findIndex(
            (holding) => holding.id === importedHolding.id,
          );
          if (existingIndex >= 0) {
            holdings[existingIndex] = importedHolding;
          } else {
            holdings.push(importedHolding);
          }
        }

        return { ...current, holdings };
      });
      return result;
    } catch (error) {
      setPortfolio((current) => ({
        ...current,
        mutationError: getErrorMessage(error),
      }));
      throw error;
    }
  };

  const removeHolding = async (holdingId: string) => {
    setPortfolio((current) => ({ ...current, mutationError: null }));

    try {
      await deleteHoldingRequest(holdingId);
      setPortfolio((current) => {
        const holdings = current.holdings.filter(
          (holding) => holding.id !== holdingId,
        );
        return {
          ...current,
          holdings,
        };
      });
    } catch (error) {
      setPortfolio((current) => ({
        ...current,
        mutationError: getErrorMessage(error),
      }));
      throw error;
    }
  };

  return {
    holdings: portfolio.holdings,
    isLoading: portfolio.isLoading,
    hasLoaded: portfolio.hasLoaded,
    loadError: portfolio.loadError,
    mutationError: portfolio.mutationError,
    storageWarning: portfolio.storageWarning,
    addHolding,
    updateHolding,
    bulkImportHoldings: bulkImport,
    deleteHolding: removeHolding,
    reload,
  };
}
