namespace PortfolioAnalyzer.Api.Contracts;

public sealed record BulkHoldingImportResponse(
    int CreatedCount,
    int UpdatedCount,
    IReadOnlyList<HoldingResponse> Holdings
);
