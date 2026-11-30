import { useState } from "react";
import { Add, UploadFileOutlined } from "@mui/icons-material";
import {
  Alert,
  Button,
  CircularProgress,
  Container,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import AllocationPlanner from "./components/AllocationPlanner";
import HoldingDialog from "./components/HoldingDialog";
import ImportHoldingsDialog from "./components/ImportHoldingsDialog";
import HoldingsTable from "./components/HoldingsTable";
import PortfolioOverview from "./components/PortfolioOverview";
import { useHoldings } from "./hooks/useHoldings";
import type { Holding } from "./types/holding";

function App() {
  const {
    holdings,
    isLoading,
    hasLoaded,
    loadError,
    mutationError,
    storageWarning,
    addHolding,
    updateHolding,
    bulkImportHoldings,
    deleteHolding,
    reload,
  } = useHoldings();
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null);
  const [holdingDialogOpen, setHoldingDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  const openAddDialog = () => {
    setEditingHolding(null);
    setHoldingDialogOpen(true);
  };

  const openEditDialog = (holding: Holding) => {
    setEditingHolding(holding);
    setHoldingDialogOpen(true);
  };

  const closeHoldingDialog = () => {
    setHoldingDialogOpen(false);
    setEditingHolding(null);
  };

  const handleDelete = async (holdingId: string) => {
    await deleteHolding(holdingId);
    setEditingHolding((current) =>
      current?.id === holdingId ? null : current,
    );
  };

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
      <Stack spacing={4}>
        <Typography
          component="h1"
          variant="h3"
          sx={{ fontWeight: 700 }}
        >
          Portfolio Analyzer
        </Typography>
        {mutationError && (
          <Alert severity="error" role="alert">
            {mutationError}
          </Alert>
        )}
        {storageWarning && (
          <Alert severity="warning" role="alert">
            {storageWarning}
          </Alert>
        )}
        {isLoading && !hasLoaded ? (
          <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
            <CircularProgress size={24} />
            <Typography>Loading holdings from the API…</Typography>
          </Stack>
        ) : !hasLoaded ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void reload()}>
                Retry
              </Button>
            }
          >
            {loadError ?? "Holdings could not be loaded."}
          </Alert>
        ) : (
          <>
            <PortfolioOverview holdings={holdings} />
            <AllocationPlanner holdings={holdings} />
            <Paper
              component="section"
              variant="outlined"
              sx={{ p: { xs: 2, sm: 3 } }}
            >
              <Stack spacing={2}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={2}
                  sx={{
                    alignItems: { xs: "stretch", sm: "center" },
                    justifyContent: "space-between",
                  }}
                >
                  <Typography component="h2" variant="h5">
                    Portfolio Holdings
                  </Typography>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1}
                    sx={{ alignItems: { xs: "flex-start", sm: "center" } }}
                  >
                    <Button
                      onClick={() => setImportDialogOpen(true)}
                      variant="outlined"
                      startIcon={<UploadFileOutlined />}
                    >
                      Import CSV
                    </Button>
                    <Button
                      onClick={openAddDialog}
                      variant="contained"
                      startIcon={<Add />}
                    >
                      Add holding
                    </Button>
                  </Stack>
                </Stack>
                <HoldingsTable
                  holdings={holdings}
                  onEdit={openEditDialog}
                  onDelete={handleDelete}
                />
              </Stack>
            </Paper>
            <HoldingDialog
              open={holdingDialogOpen}
              holding={editingHolding}
              existingHoldings={holdings}
              onAdd={addHolding}
              onUpdate={updateHolding}
              onEditDuplicate={openEditDialog}
              onClose={closeHoldingDialog}
            />
            {importDialogOpen && (
              <ImportHoldingsDialog
                open={importDialogOpen}
                existingHoldings={holdings}
                onImport={bulkImportHoldings}
                onClose={() => setImportDialogOpen(false)}
              />
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}

export default App;
