import { useState, type ChangeEvent } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { DownloadOutlined, UploadFileOutlined } from "@mui/icons-material";
import type {
  BulkHoldingImportResult,
  Holding,
  HoldingInput,
} from "../types/holding";
import { formatCurrency } from "../utils/formatCurrency";
import {
  parseHoldingsCsv,
  type CsvHoldingPreviewRow,
} from "../utils/holdingsCsv";

interface ImportHoldingsDialogProps {
  open: boolean;
  existingHoldings: Holding[];
  onImport: (holdings: HoldingInput[]) => Promise<BulkHoldingImportResult>;
  onClose: () => void;
}

const ImportHoldingsDialog = ({
  open,
  existingHoldings,
  onImport,
  onClose,
}: ImportHoldingsDialogProps) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<CsvHoldingPreviewRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] =
    useState<BulkHoldingImportResult | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const importableRows = rows.filter(
    (row): row is CsvHoldingPreviewRow & { value: number } =>
      row.error === null && row.value !== null,
  );
  const invalidRowCount = rows.length - importableRows.length;
  const canImport =
    !fileError &&
    rows.length > 0 &&
    invalidRowCount === 0 &&
    !isReading &&
    !isImporting &&
    importResult === null;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";

    if (!file) {
      return;
    }

    setFileName(file.name);
    setRows([]);
    setFileError(null);
    setImportError(null);
    setImportResult(null);

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setFileError("Choose a .csv file.");
      return;
    }

    setIsReading(true);
    try {
      const contents = await file.text();
      const preview = parseHoldingsCsv(contents, existingHoldings);
      setRows(preview.rows);
      setFileError(preview.error);
    } catch (error) {
      setFileError(
        error instanceof Error
          ? error.message
          : "The CSV file could not be read.",
      );
    } finally {
      setIsReading(false);
    }
  };

  const handleImport = async () => {
    if (!canImport) {
      return;
    }

    setIsImporting(true);
    setImportError(null);
    try {
      const result = await onImport(
        importableRows.map(({ ticker, name, value }) => ({
          ticker,
          name,
          value,
        })),
      );
      setImportResult(result);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : "The CSV holdings could not be imported.",
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const template = new Blob(["Ticker,Name,Value\r\n"], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(template);
    const link = document.createElement("a");
    link.href = url;
    link.download = "portfolio-holdings-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSample = () => {
    const sample = [
      "Ticker,Name,Value",
      'VXUS,"Vanguard Total International Stock ETF",25000.00',
      'VEA,"Vanguard FTSE Developed Markets ETF",15000.00',
      'SCHD,"Schwab U.S. Dividend Equity ETF",10000.00',
      "",
    ].join("\r\n");
    const file = new Blob([sample], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "portfolio-holdings-sample.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!isImporting) {
          onClose();
        }
      }}
      fullWidth
      maxWidth="md"
      aria-labelledby="import-holdings-title"
    >
      <DialogTitle id="import-holdings-title">
        Import holdings from CSV
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Use columns named Ticker, Name, and Value. Value is the total
            holding value, not the share count. Plain numbers and currency
            values such as $1,250.00 are supported. Unknown tickers are allowed
            and will appear as unclassified.
          </Typography>
          <Paper
            component="pre"
            variant="outlined"
            sx={{
              m: 0,
              p: 1.5,
              fontFamily: "monospace",
              fontSize: "0.8rem",
              whiteSpace: "pre-wrap",
            }}
          >
            {'Ticker,Name,Value\nVTI,"Vanguard Total Stock Market ETF",50000'}
          </Paper>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1}
            sx={{ alignItems: { xs: "stretch", sm: "center" } }}
          >
            <Button
              component="label"
              variant="outlined"
              startIcon={<UploadFileOutlined />}
            >
              Choose CSV
              <input
                type="file"
                accept=".csv,text/csv"
                hidden
                onChange={(event) => void handleFileChange(event)}
              />
            </Button>
            <Button
              onClick={handleDownloadTemplate}
              startIcon={<DownloadOutlined />}
            >
              Download template
            </Button>
            <Button
              onClick={handleDownloadSample}
              startIcon={<DownloadOutlined />}
            >
              Download sample CSV
            </Button>
            {fileName && (
              <Typography variant="body2" color="text.secondary">
                {fileName}
              </Typography>
            )}
          </Stack>

          {isReading && <CircularProgress size={24} aria-label="Reading CSV" />}
          {fileError && <Alert severity="error">{fileError}</Alert>}
          {importError && <Alert severity="error">{importError}</Alert>}
          {importResult && (
            <Alert severity="success">
              Import complete: {importResult.createdCount} added and{" "}
              {importResult.updatedCount} updated.
            </Alert>
          )}

          {rows.length > 0 && !importResult && (
            <>
              <Stack
                direction="row"
                spacing={1}
                useFlexGap
                sx={{ flexWrap: "wrap" }}
              >
                <Chip
                  label={`${importableRows.length} ready`}
                  color={importableRows.length > 0 ? "success" : "default"}
                  size="small"
                />
                <Chip
                  label={`${rows.filter((row) => row.existing && !row.error).length} will update`}
                  color="warning"
                  size="small"
                />
                <Chip
                  label={`${rows.filter((row) => !row.existing && !row.error).length} new`}
                  size="small"
                />
                {invalidRowCount > 0 && (
                  <Chip
                    label={`${invalidRowCount} need fixing`}
                    color="error"
                    size="small"
                  />
                )}
              </Stack>
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ maxHeight: 360 }}
              >
                <Table size="small" stickyHeader aria-label="CSV import preview">
                  <TableHead>
                    <TableRow>
                      <TableCell>Row</TableCell>
                      <TableCell>Ticker</TableCell>
                      <TableCell>Name</TableCell>
                      <TableCell align="right">Value</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow
                        key={`${row.rowNumber}-${row.ticker}`}
                        sx={row.error ? { bgcolor: "action.hover" } : undefined}
                      >
                        <TableCell>{row.rowNumber}</TableCell>
                        <TableCell>{row.ticker || "—"}</TableCell>
                        <TableCell>
                          <Typography variant="body2">{row.name || "—"}</Typography>
                          {row.error && (
                            <Typography variant="caption" color="error">
                              {row.error}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {row.value === null
                            ? "—"
                            : formatCurrency(row.value)}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={
                              row.error
                                ? "Invalid"
                                : row.existing
                                  ? "Update"
                                  : "Add"
                            }
                            color={
                              row.error
                                ? "error"
                                : row.existing
                                  ? "warning"
                                  : "success"
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {invalidRowCount > 0 && (
                <Alert severity="warning">
                  Fix the marked rows in your spreadsheet and choose the CSV
                  again. Nothing will be imported until every row is valid.
                </Alert>
              )}
            </>
          )}
          {importResult && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                Your portfolio has been refreshed with the imported values.
              </Typography>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {importResult ? (
          <Button onClick={onClose} variant="contained">
            Done
          </Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={isImporting}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleImport()}
              disabled={!canImport}
              variant="contained"
              startIcon={
                isImporting ? (
                  <CircularProgress size={16} color="inherit" />
                ) : undefined
              }
            >
              {isImporting
                ? "Importing…"
                : `Import ${importableRows.length} ${
                    importableRows.length === 1 ? "holding" : "holdings"
                  }`}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ImportHoldingsDialog;
