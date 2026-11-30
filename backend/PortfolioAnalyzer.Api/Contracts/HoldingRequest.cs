using System.ComponentModel.DataAnnotations;

namespace PortfolioAnalyzer.Api.Contracts;

public sealed class HoldingRequest
{
    [Required, StringLength(20)]
    public string Ticker { get; set; } = string.Empty;

    [Required, StringLength(120)]
    public string Name { get; set; } = string.Empty;

    [Range(typeof(decimal), "0", "79228162514264337593543950335")]
    public decimal Value { get; set; }
}
