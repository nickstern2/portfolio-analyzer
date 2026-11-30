namespace PortfolioAnalyzer.Api.Contracts;

public sealed record AllocationTargetResponse(
    string AssetClass,
    decimal TargetPercentage
);
