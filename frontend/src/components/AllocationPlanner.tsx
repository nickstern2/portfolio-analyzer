import { useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  InputAdornment,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore, SaveOutlined } from "@mui/icons-material";
import type { AllocationTarget } from "../types/allocationTarget";
import type { Holding } from "../types/holding";
import { formatCurrency } from "../utils/formatCurrency";
import { getAllocationTargets, saveAllocationTargets } from "../utils/holdingsApi";

interface AllocationPlannerProps {
  holdings: Holding[];
}

const defaultAssetClasses = [
  "Equity",
  "Fixed income",
];

const assetClassColors: Record<string, string> = {
  Equity: "#2563eb",
  "Fixed income": "#059669",
  "Real estate": "#d97706",
  Unclassified: "#64748b",
};

const fallbackColors = ["#7c3aed", "#0891b2", "#db2777", "#ca8a04"];

const getAssetClassColor = (assetClass: string) => {
  const knownColor = assetClassColors[assetClass];
  if (knownColor) {
    return knownColor;
  }

  const colorIndex = Array.from(assetClass).reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  return fallbackColors[colorIndex % fallbackColors.length];
};

const AllocationPlanner = ({ holdings }: AllocationPlannerProps) => {
  const [savedTargets, setSavedTargets] = useState<AllocationTarget[]>([]);
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>({});
  const [isLoadingTargets, setIsLoadingTargets] = useState(true);
  const [isSavingTargets, setIsSavingTargets] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveComplete, setSaveComplete] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;

    getAllocationTargets()
      .then((targets) => {
        if (isMounted) {
          setSavedTargets(targets);
          setDraftTargets(
            Object.fromEntries(
              targets.map((target) => [
                target.assetClass,
                String(target.targetPercentage),
              ]),
            ),
          );
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Allocation targets could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingTargets(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [loadAttempt]);

  const assetClasses = useMemo(
    () =>
      Array.from(
        new Set([
          ...defaultAssetClasses,
          ...holdings.map(
            (holding) => holding.fundInfo?.assetClass ?? "Unclassified",
          ),
          ...savedTargets.map((target) => target.assetClass),
        ]),
      ).sort((left, right) => left.localeCompare(right)),
    [holdings, savedTargets],
  );

  const totalValue = holdings.reduce(
    (total, holding) => total + holding.value,
    0,
  );
  const currentByAssetClass = useMemo(
    () =>
      holdings.reduce<Map<string, number>>((totals, holding) => {
        const assetClass = holding.fundInfo?.assetClass ?? "Unclassified";
        totals.set(
          assetClass,
          (totals.get(assetClass) ?? 0) + holding.value,
        );
        return totals;
      }, new Map()),
    [holdings],
  );
  const currentClassAllocations = useMemo(
    () =>
      Array.from(currentByAssetClass, ([category, value]) => ({
        category,
        value,
      })).sort((left, right) => right.value - left.value),
    [currentByAssetClass],
  );
  const currentByRegion = useMemo(() => {
    const totals = new Map<string, number>();
    for (const holding of holdings) {
      const region = holding.fundInfo?.region ?? "Unclassified";
      totals.set(region, (totals.get(region) ?? 0) + holding.value);
    }

    return Array.from(totals, ([category, value]) => ({ category, value }))
      .sort((left, right) => right.value - left.value);
  }, [holdings]);

  const targetValues = assetClasses.map((assetClass) => {
    const rawValue = draftTargets[assetClass] ?? "";
    return {
      assetClass,
      rawValue,
      value: rawValue.trim() === "" ? 0 : Number(rawValue),
    };
  });
  const targetsValid = targetValues.every(
    ({ rawValue, value }) =>
      rawValue.trim() === "" ||
      (Number.isFinite(value) &&
        value >= 0 &&
        value <= 100 &&
        Math.round(value * 100) === value * 100),
  );
  const targetTotal = targetValues.reduce(
    (total, target) => total + (Number.isFinite(target.value) ? target.value : 0),
    0,
  );
  const targetsSumTo100 = targetsValid && Math.abs(targetTotal - 100) < 0.001;
  const savedTargetValues = new Map(
    savedTargets.map((target) => [
      target.assetClass,
      target.targetPercentage,
    ]),
  );
  const hasTargetChanges = targetValues.some(({ assetClass, rawValue, value }) => {
    const draftValue = rawValue.trim() === "" ? 0 : value;
    return (
      !Number.isFinite(draftValue) ||
      draftValue !== (savedTargetValues.get(assetClass) ?? 0)
    );
  });

  const handleTargetChange = (assetClass: string, value: string) => {
    setDraftTargets((current) => ({ ...current, [assetClass]: value }));
    setSaveError(null);
    setSaveComplete(false);
  };

  const handleSaveTargets = async () => {
    if (!targetsSumTo100) {
      return;
    }

    setIsSavingTargets(true);
    setSaveError(null);
    setSaveComplete(false);

    try {
      const targets = await saveAllocationTargets(
        targetValues.map(({ assetClass, value }) => ({
          assetClass,
          targetPercentage: value,
        })),
      );
      setSavedTargets(targets);
      setDraftTargets(
        Object.fromEntries(
          targets.map((target) => [
            target.assetClass,
            String(target.targetPercentage),
          ]),
        ),
      );
      setSaveComplete(true);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Allocation targets could not be saved.",
      );
    } finally {
      setIsSavingTargets(false);
    }
  };

  const handleClearTargets = async () => {
    setIsSavingTargets(true);
    setSaveError(null);
    setSaveComplete(false);

    try {
      await saveAllocationTargets([]);
      setSavedTargets([]);
      setDraftTargets({});
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Allocation targets could not be cleared.",
      );
    } finally {
      setIsSavingTargets(false);
    }
  };

  return (
    <Card
      component="section"
      variant="outlined"
      aria-labelledby="allocation-planner-heading"
    >
      <CardContent sx={{ p: { xs: 2, sm: 3 }, "&:last-child": { pb: 3 } }}>
        <Stack spacing={2.5}>
          <Box>
            <Typography
              id="allocation-planner-heading"
              component="h2"
              variant="h6"
            >
              Portfolio allocation plan
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Review your current mix, compare it with your target, and see an
              approximate class-level adjustment.
            </Typography>
          </Box>

          <Stack spacing={1.5}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={0.5}
              sx={{
                justifyContent: "space-between",
                alignItems: { xs: "flex-start", sm: "baseline" },
              }}
            >
              <Typography
                component="h3"
                variant="subtitle1"
                sx={{ fontWeight: 600 }}
              >
                Current portfolio mix
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formatCurrency(totalValue)} total
              </Typography>
            </Stack>

              {currentClassAllocations.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Add holdings to see your allocation by asset class.
                </Typography>
              ) : (
                <>
                  {totalValue > 0 ? (
                    <Box
                      role="img"
                      aria-label={`Current allocation: ${currentClassAllocations
                        .map(
                          ({ category, value }) =>
                            `${category} ${((value / totalValue) * 100).toFixed(1)}%`,
                        )
                        .join(", ")}`}
                      sx={{
                        display: "flex",
                        width: "100%",
                        height: 16,
                        overflow: "hidden",
                        borderRadius: 8,
                        bgcolor: "action.hover",
                      }}
                    >
                      {currentClassAllocations.map(
                        ({ category, value }) => (
                          <Box
                            key={category}
                            aria-hidden="true"
                            sx={{
                              width: `${(value / totalValue) * 100}%`,
                              bgcolor: getAssetClassColor(category),
                            }}
                          />
                        ),
                      )}
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Add holding values to see the portfolio mix.
                    </Typography>
                  )}
                  <Stack
                    direction="row"
                    spacing={2}
                    useFlexGap
                    sx={{ flexWrap: "wrap" }}
                  >
                    {currentClassAllocations.map(
                      ({ category, value }) => (
                        <Stack
                          key={category}
                          direction="row"
                          spacing={0.75}
                          sx={{ alignItems: "center" }}
                        >
                          <Box
                            aria-hidden="true"
                            sx={{
                              width: 10,
                              height: 10,
                              flexShrink: 0,
                              borderRadius: "50%",
                              bgcolor: getAssetClassColor(category),
                            }}
                          />
                          <Typography variant="body2">
                            {category}
                            <Box
                              component="span"
                              sx={{ ml: 0.5, color: "text.secondary" }}
                            >
                              {totalValue > 0
                                ? `${((value / totalValue) * 100).toFixed(1)}%`
                                : "0.0%"}
                            </Box>
                          </Typography>
                        </Stack>
                      ),
                    )}
                  </Stack>
                </>
              )}
          </Stack>

          <Accordion
            disableGutters
            elevation={0}
            variant="outlined"
            sx={{
              borderRadius: 1,
              "&::before": { display: "none" },
            }}
          >
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={{ xs: 0, sm: 1 }}
                sx={{ alignItems: { xs: "flex-start", sm: "center" } }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Regional exposure
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Informational only
                </Typography>
              </Stack>
            </AccordionSummary>
            <AccordionDetails>
              {currentByRegion.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Add holdings to see regional exposure.
                </Typography>
              ) : (
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: {
                      xs: "minmax(0, 1fr)",
                      sm: "repeat(2, minmax(0, 1fr))",
                    },
                    gap: 2,
                  }}
                >
                  {currentByRegion.map(({ category, value }) => {
                    const percentage =
                      totalValue > 0 ? (value / totalValue) * 100 : 0;

                    return (
                      <Stack key={category} spacing={0.5}>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{
                            justifyContent: "space-between",
                            alignItems: "baseline",
                          }}
                        >
                          <Typography variant="body2">{category}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatCurrency(value)} · {percentage.toFixed(1)}%
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={Math.min(percentage, 100)}
                          aria-label={`${category} regional exposure`}
                        />
                      </Stack>
                    );
                  })}
                </Box>
              )}
            </AccordionDetails>
          </Accordion>

          <Divider />

          <Stack spacing={1.5}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              sx={{
                justifyContent: "space-between",
                alignItems: { xs: "stretch", sm: "center" },
              }}
            >
              <Box>
                <Typography
                  component="h3"
                  variant="subtitle1"
                  sx={{ fontWeight: 600 }}
                >
                  Compare with your target
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Choose your own percentages. Targets must add up to 100%.
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} sx={{ alignSelf: { xs: "flex-start", sm: "auto" } }}>
                {savedTargets.length > 0 && (
                  <Button
                    onClick={handleClearTargets}
                    disabled={isLoadingTargets || isSavingTargets}
                    color="inherit"
                  >
                    Clear targets
                  </Button>
                )}
                {hasTargetChanges && (
                  <Button
                    onClick={handleSaveTargets}
                    disabled={
                      isLoadingTargets ||
                      loadError !== null ||
                      isSavingTargets ||
                      !targetsSumTo100
                    }
                    variant="contained"
                    startIcon={<SaveOutlined />}
                  >
                    {isSavingTargets ? "Saving…" : "Save targets"}
                  </Button>
                )}
              </Stack>
            </Stack>

            <Stack
              direction="row"
              spacing={1.5}
              sx={{ alignItems: "center" }}
            >
              <Typography variant="body2" sx={{ minWidth: 105 }}>
                Target total
              </Typography>
              <LinearProgress
                variant="determinate"
                color={targetsSumTo100 ? "success" : "primary"}
                value={Math.min(Math.max(targetTotal, 0), 100)}
                aria-label={`Target total ${targetTotal.toFixed(2)} percent`}
                sx={{ flex: 1, height: 8, borderRadius: 4 }}
              />
              <Typography
                variant="body2"
                sx={{ minWidth: 74, textAlign: "right", fontWeight: 600 }}
              >
                {targetTotal.toFixed(2)}%
              </Typography>
            </Stack>

            {isLoadingTargets ? (
              <CircularProgress size={24} aria-label="Loading targets" />
            ) : loadError ? (
              <Alert
                severity="error"
                action={
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => {
                      setIsLoadingTargets(true);
                      setLoadError(null);
                      setLoadAttempt((attempt) => attempt + 1);
                    }}
                  >
                    Retry
                  </Button>
                }
              >
                {loadError}
              </Alert>
            ) : (
              <>
                {!targetsSumTo100 && (
                  <Alert severity={targetsValid ? "info" : "warning"}>
                    {targetsValid
                      ? "Add target percentages until the total is 100% to see rebalance estimates."
                      : "Enter percentages from 0 to 100 with up to two decimal places."}
                  </Alert>
                )}

                <Box
                  sx={{
                    display: { xs: "none", sm: "grid" },
                    gridTemplateColumns:
                      "minmax(0, 1fr) 110px 120px minmax(175px, 1fr)",
                    gap: 1.5,
                    px: 1.5,
                  }}
                >
                  <Typography variant="caption" color="text.secondary">
                    Asset class
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Actual
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Target
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Difference
                  </Typography>
                </Box>

                <Stack spacing={1}>
                  {assetClasses.map((assetClass) => {
                    const currentValue =
                      currentByAssetClass.get(assetClass) ?? 0;
                    const currentPercentage =
                      totalValue > 0 ? (currentValue / totalValue) * 100 : 0;
                    const targetPercentage = Number(
                      draftTargets[assetClass] ?? "0",
                    );
                    const safeTargetPercentage = Number.isFinite(
                      targetPercentage,
                    )
                      ? targetPercentage
                      : 0;
                    const targetValue =
                      (totalValue * safeTargetPercentage) / 100;
                    const difference = targetValue - currentValue;
                    const drift = currentPercentage - safeTargetPercentage;
                    const estimate =
                      !targetsValid
                        ? "Fix target values"
                        : !targetsSumTo100
                          ? "Complete target mix"
                          : totalValue <= 0
                            ? "Add holding values"
                            : Math.abs(difference) < 0.01
                              ? "On target"
                              : `${difference > 0 ? "Buy" : "Sell"} ${formatCurrency(Math.abs(difference))}`;
                    const driftLabel =
                      !Number.isFinite(targetPercentage)
                        ? "Enter a valid target"
                        : Math.abs(drift) < 0.05
                          ? "On target"
                          : `${Math.abs(drift).toFixed(1)} pts ${
                              drift > 0 ? "over" : "under"
                            } target`;
                    const estimateColor =
                      targetsSumTo100 && totalValue > 0
                        ? difference > 0.01
                          ? "primary.main"
                          : difference < -0.01
                            ? "warning.main"
                            : "success.main"
                        : "text.secondary";

                    return (
                      <Paper
                        key={assetClass}
                        variant="outlined"
                        sx={{ p: { xs: 1.25, sm: 1.5 } }}
                      >
                        <Box
                          sx={{
                            display: "grid",
                            gridTemplateColumns: {
                              xs: "minmax(0, 1fr) 78px 102px",
                              sm: "minmax(0, 1fr) 110px 120px minmax(175px, 1fr)",
                            },
                            gap: 1.5,
                            alignItems: "center",
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: "center", minWidth: 0 }}
                          >
                            <Box
                              aria-hidden="true"
                              sx={{
                                width: 10,
                                height: 10,
                                flexShrink: 0,
                                borderRadius: "50%",
                                bgcolor: getAssetClassColor(assetClass),
                              }}
                            />
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {assetClass}
                            </Typography>
                          </Stack>
                          <Box>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: { xs: "block", sm: "none" } }}
                            >
                              Actual
                            </Typography>
                            <Typography variant="body2">
                              {currentPercentage.toFixed(1)}%
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {formatCurrency(currentValue)}
                            </Typography>
                          </Box>
                          <TextField
                            label="Target"
                            type="number"
                            size="small"
                            value={draftTargets[assetClass] ?? ""}
                            onChange={(event) =>
                              handleTargetChange(
                                assetClass,
                                event.target.value,
                              )
                            }
                            disabled={
                              isLoadingTargets ||
                              isSavingTargets ||
                              loadError !== null
                            }
                            slotProps={{
                              htmlInput: { min: 0, max: 100, step: 0.01 },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    %
                                  </InputAdornment>
                                ),
                              },
                            }}
                          />
                          <Box sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }}>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: { xs: "block", sm: "none" } }}
                            >
                              Difference
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{ fontWeight: 600, color: estimateColor }}
                            >
                              {estimate}
                            </Typography>
                            {targetsValid && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {driftLabel}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </Paper>
                    );
                  })}
                </Stack>
              </>
            )}

            {saveError && <Alert severity="error">{saveError}</Alert>}
            {saveComplete && (
              <Alert severity="success">Allocation targets saved.</Alert>
            )}
          </Stack>

          <Typography variant="caption" color="text.secondary">
            Estimates are approximate class-level adjustments, not specific
            trade instructions, and exclude taxes, fees, and market movements.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
};

export default AllocationPlanner;
