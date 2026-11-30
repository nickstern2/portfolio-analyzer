using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortfolioAnalyzer.Api.Contracts;
using PortfolioAnalyzer.Api.Data;
using PortfolioAnalyzer.Api.Models;

namespace PortfolioAnalyzer.Api.Controllers;

[ApiController]
[Route("api/allocation-targets")]
public sealed class AllocationTargetsController(PortfolioDbContext dbContext)
    : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AllocationTargetResponse>>> Get(
        CancellationToken cancellationToken
    )
    {
        var targets = await dbContext.AllocationTargets
            .AsNoTracking()
            .OrderBy(target => target.AssetClass)
            .Select(target => new AllocationTargetResponse(
                target.AssetClass,
                target.TargetPercentage
            ))
            .ToListAsync(cancellationToken);

        return Ok(targets);
    }

    [HttpPut]
    public async Task<ActionResult<IReadOnlyList<AllocationTargetResponse>>> Replace(
        List<AllocationTargetRequest> requests,
        CancellationToken cancellationToken
    )
    {
        var normalizedTargets = new List<AllocationTarget>();
        var assetClasses = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var request in requests)
        {
            var assetClass = request.AssetClass.Trim();
            if (!assetClasses.Add(assetClass))
            {
                return BadRequest(
                    $"Asset class '{assetClass}' appears more than once."
                );
            }

            if (decimal.Round(request.TargetPercentage, 2) != request.TargetPercentage)
            {
                return BadRequest(
                    "Target percentages can have at most two decimal places."
                );
            }

            normalizedTargets.Add(
                new AllocationTarget
                {
                    AssetClass = assetClass,
                    TargetPercentage = request.TargetPercentage,
                }
            );
        }

        if (
            normalizedTargets.Count > 0
            && normalizedTargets.Sum(target => target.TargetPercentage) != 100m
        )
        {
            return BadRequest("Target percentages must add up to 100.");
        }

        var existingTargets = await dbContext.AllocationTargets.ToListAsync(
            cancellationToken
        );
        dbContext.AllocationTargets.RemoveRange(existingTargets);
        dbContext.AllocationTargets.AddRange(normalizedTargets);
        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(
            normalizedTargets
                .OrderBy(target => target.AssetClass)
                .Select(target => new AllocationTargetResponse(
                    target.AssetClass,
                    target.TargetPercentage
                ))
                .ToArray()
        );
    }
}
