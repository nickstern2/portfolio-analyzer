using Microsoft.AspNetCore.Mvc;
using PortfolioAnalyzer.Api.Contracts;
using PortfolioAnalyzer.Api.Data;

namespace PortfolioAnalyzer.Api.Controllers;

[ApiController]
[Route("api/fund-catalog")]
public sealed class FundCatalogController(FundCatalogService fundCatalog) : ControllerBase
{
    [HttpGet]
    public ActionResult<IReadOnlyList<FundCatalogEntry>> Search(
        [FromQuery] string? query
    ) => Ok(fundCatalog.Search(query));
}
