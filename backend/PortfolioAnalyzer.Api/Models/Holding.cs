namespace PortfolioAnalyzer.Api.Models;

public sealed class Holding
{
    public Guid Id { get; set; }

    public string Ticker { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public decimal Value { get; set; }
}
