using System.ComponentModel.DataAnnotations;

namespace PortfolioAnalyzer.Api.Contracts;

public sealed class AllocationTargetRequest
{
    [Required, StringLength(60)]
    public string AssetClass { get; set; } = string.Empty;

    [Range(typeof(decimal), "0", "100")]
    public decimal TargetPercentage { get; set; }
}
