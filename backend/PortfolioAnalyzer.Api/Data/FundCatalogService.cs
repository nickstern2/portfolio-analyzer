using System.Text.Json;
using PortfolioAnalyzer.Api.Contracts;

namespace PortfolioAnalyzer.Api.Data;

public sealed class FundCatalogService
{
    private const string ResourceName =
        "PortfolioAnalyzer.Api.Data.fund-catalog.json";
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);
    private readonly IReadOnlyList<FundCatalogEntry> entries;

    public FundCatalogService()
    {
        using var stream =
            typeof(FundCatalogService).Assembly.GetManifestResourceStream(
                ResourceName
            )
            ?? throw new InvalidOperationException(
                $"Embedded fund catalog resource '{ResourceName}' was not found."
            );

        entries =
            JsonSerializer.Deserialize<List<FundCatalogEntry>>(stream, JsonOptions)
            ?? throw new InvalidOperationException(
                "The embedded fund catalog could not be read."
            );
    }

    public IReadOnlyList<FundCatalogEntry> Search(string? query)
    {
        var term = query?.Trim();
        if (string.IsNullOrEmpty(term))
        {
            return entries;
        }

        return entries
            .Where(entry =>
                new[]
                {
                    entry.Ticker,
                    entry.Name,
                    entry.Issuer,
                    entry.AssetClass,
                    entry.Region,
                    entry.Focus,
                }.Any(value =>
                    value.Contains(term, StringComparison.OrdinalIgnoreCase)
                )
            )
            .ToArray();
    }

    public FundCatalogEntry? FindByTicker(string ticker) =>
        entries.FirstOrDefault(entry =>
            string.Equals(
                entry.Ticker,
                ticker,
                StringComparison.OrdinalIgnoreCase
            )
        );
}
