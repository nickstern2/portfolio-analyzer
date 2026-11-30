import { useEffect, useState } from "react";
import {
  Autocomplete,
  Alert,
  Box,
  Button,
  Chip,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Add, SaveOutlined } from "@mui/icons-material";
import {
  Controller,
  useForm,
  useWatch,
  type SubmitHandler,
} from "react-hook-form";
import { NumericFormat } from "react-number-format";
import type { Holding, HoldingInput } from "../types/holding";
import type { FundCatalogEntry } from "../types/fundCatalog";
import { getFundCatalog } from "../utils/holdingsApi";

interface HoldingFormProps {
  holding: Holding | null;
  existingHoldings: Holding[];
  onAdd: (holding: HoldingInput) => Promise<void>;
  onUpdate: (holding: Holding) => Promise<void>;
  onEditDuplicate: (holding: Holding) => void;
  onCancel: () => void;
}

interface HoldingFormValues {
  ticker: string;
  name: string;
  value: string;
}

const emptyValues: HoldingFormValues = { ticker: "", name: "", value: "" };

const HoldingForm = ({
  holding,
  existingHoldings,
  onAdd,
  onUpdate,
  onEditDuplicate,
  onCancel,
}: HoldingFormProps) => {
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<HoldingFormValues>({
    defaultValues: holding
      ? {
          ticker: holding.ticker,
          name: holding.name,
          value: String(holding.value),
        }
      : emptyValues,
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fundCatalog, setFundCatalog] = useState<FundCatalogEntry[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const tickerValue = useWatch({ control, name: "ticker" });
  const normalizedTicker = (tickerValue ?? "").trim().toUpperCase();
  const duplicateHolding =
    normalizedTicker.length > 0
      ? existingHoldings.find(
          (existingHolding) =>
            existingHolding.id !== holding?.id &&
            existingHolding.ticker.trim().toUpperCase() === normalizedTicker,
        ) ?? null
      : null;
  const selectedFund =
    fundCatalog.find(
      (entry) => entry.ticker === normalizedTicker,
    ) ?? null;

  useEffect(() => {
    let isMounted = true;

    getFundCatalog()
      .then((entries) => {
        if (isMounted) {
          setFundCatalog(entries);
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          setCatalogError(
            error instanceof Error
              ? error.message
              : "The sample fund catalog could not be loaded.",
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const values = holding
      ? {
          ticker: holding.ticker,
          name: holding.name,
          value: String(holding.value),
        }
      : emptyValues;

    reset(values);
  }, [holding, reset]);

  const onSubmit: SubmitHandler<HoldingFormValues> = async (values) => {
    if (duplicateHolding) {
      return;
    }

    const updatedHolding = {
      ticker: normalizedTicker,
      name: values.name.trim(),
      value: Number(values.value),
    };

    setSubmitError(null);
    try {
      if (holding) {
        await onUpdate({ id: holding.id, ...updatedHolding });
      } else {
        await onAdd(updatedHolding);
        reset(emptyValues);
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Unable to save this holding.",
      );
    }
  };

  return (
    <Box
      component="form"
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      sx={{ p: { xs: 2, sm: 3 } }}
    >
      <Stack spacing={2}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1.5fr 1fr" },
            gap: 2,
          }}
        >
          <Controller
            name="ticker"
            control={control}
            rules={{
              required: "Ticker is required.",
              validate: (value) =>
                value.trim().length > 0 || "Ticker is required.",
            }}
            render={({ field }) => (
              <Autocomplete<FundCatalogEntry, false, false, true>
                freeSolo
                options={fundCatalog}
                value={field.value || null}
                getOptionLabel={(option) =>
                  typeof option === "string" ? option : option.ticker
                }
                isOptionEqualToValue={(option, value) =>
                  typeof value !== "string" && option.ticker === value.ticker
                }
                filterOptions={(options, { inputValue }) => {
                  const query = inputValue.trim().toLowerCase();
                  return options.filter((option) =>
                    [
                      option.ticker,
                      option.name,
                      option.issuer,
                      option.assetClass,
                      option.region,
                      option.focus,
                    ]
                      .join(" ")
                      .toLowerCase()
                      .includes(query),
                  );
                }}
                onChange={(_, value) => {
                  if (typeof value === "string") {
                    field.onChange(value);
                  } else {
                    field.onChange(value?.ticker ?? "");
                    if (value) {
                      setValue("name", value.name, { shouldValidate: true });
                    }
                  }
                }}
                onInputChange={(_, value, reason) => {
                  if (reason === "input") {
                    field.onChange(value);
                  }
                }}
                noOptionsText="No catalog match; you can still enter this ticker."
                renderOption={(props, option) => (
                  <li {...props}>
                    <Stack spacing={0.25}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {option.ticker} · {option.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {option.assetClass} · {option.region} · {option.focus}
                      </Typography>
                    </Stack>
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    inputRef={field.ref}
                    onBlur={field.onBlur}
                    label="Ticker"
                    error={Boolean(errors.ticker)}
                    helperText={
                      errors.ticker?.message ??
                      "Choose a catalog match or enter any ticker."
                    }
                    fullWidth
                  />
                )}
              />
            )}
          />
          <Controller
            name="name"
            control={control}
            rules={{
              required: "Name is required.",
              validate: (value) =>
                value.trim().length > 0 || "Name is required.",
            }}
            render={({ field: { ref, ...field } }) => (
              <TextField
                {...field}
                inputRef={ref}
                label="Name"
                error={Boolean(errors.name)}
                helperText={errors.name?.message}
                fullWidth
              />
            )}
          />
          <Controller
            name="value"
            control={control}
            rules={{
              required: "Value is required.",
              validate: (value) => {
                const amount = Number(value);
                return (
                  (value.trim() !== "" &&
                    Number.isFinite(amount) &&
                    amount >= 0) ||
                  "Enter a valid non-negative value."
                );
              },
            }}
            render={({ field: { ref, value, onChange, ...field } }) => (
              <NumericFormat
                {...field}
                value={value}
                getInputRef={ref}
                onValueChange={({ value: numericValue }) =>
                  onChange(numericValue)
                }
                customInput={TextField}
                thousandSeparator
                prefix="$"
                valueIsNumericString
                label="Value"
                type="text"
                slotProps={{ htmlInput: { inputMode: "decimal" } }}
                error={Boolean(errors.value)}
                helperText={errors.value?.message}
                fullWidth
              />
            )}
          />
        </Box>
        {catalogError && (
          <Alert severity="warning">
            {catalogError} You can still enter the ticker and name manually.
          </Alert>
        )}
        {duplicateHolding && (
          <Alert
            severity="warning"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => onEditDuplicate(duplicateHolding)}
              >
                Edit {duplicateHolding.ticker}
              </Button>
            }
          >
            {duplicateHolding.ticker} is already in your portfolio. Edit the
            existing holding instead.
          </Alert>
        )}
        {selectedFund && (
          <Alert severity="info" icon={false}>
            <Stack spacing={0.75}>
              <Stack
                direction="row"
                spacing={1}
                useFlexGap
                sx={{ flexWrap: "wrap" }}
              >
                <Chip
                  size="small"
                  label={selectedFund.assetClass}
                  color="primary"
                  variant="outlined"
                />
                <Chip
                  size="small"
                  label={selectedFund.region}
                  variant="outlined"
                />
                <Chip
                  size="small"
                  label={selectedFund.focus}
                  variant="outlined"
                />
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Sample catalog entry · checked {selectedFund.lastVerified} ·{" "}
                <Link
                  href={selectedFund.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {selectedFund.issuer} source
                </Link>
              </Typography>
            </Stack>
          </Alert>
        )}
        {Object.keys(errors).length > 0 && (
          <Alert severity="error">
            Please fix the highlighted fields before saving.
          </Alert>
        )}
        {submitError && <Alert severity="error">{submitError}</Alert>}
        <Stack
          direction="row"
          spacing={1}
          sx={{ justifyContent: "flex-end" }}
        >
          <Button onClick={onCancel} color="inherit" disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting || duplicateHolding !== null}
            startIcon={holding ? <SaveOutlined /> : <Add />}
          >
            {holding ? "Save changes" : "Add holding"}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
};

export default HoldingForm;
