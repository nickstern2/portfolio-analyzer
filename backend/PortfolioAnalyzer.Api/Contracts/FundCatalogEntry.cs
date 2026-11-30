namespace PortfolioAnalyzer.Api.Contracts;

public sealed record FundCatalogEntry(
    string Ticker,
    string Name,
    string Issuer,
    string AssetClass,
    string Region,
    string Focus,
    string SourceUrl,
    DateOnly LastVerified
);
