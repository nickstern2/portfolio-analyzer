namespace PortfolioAnalyzer.Api.Contracts;

public sealed record HoldingResponse(
    Guid Id,
    string Ticker,
    string Name,
    decimal Value,
    FundCatalogEntry? FundInfo
);
