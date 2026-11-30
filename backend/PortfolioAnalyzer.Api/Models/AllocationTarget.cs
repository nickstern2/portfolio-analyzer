namespace PortfolioAnalyzer.Api.Models;

public sealed class AllocationTarget
{
    public string AssetClass { get; set; } = string.Empty;

    public decimal TargetPercentage { get; set; }
}
