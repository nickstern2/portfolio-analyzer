using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortfolioAnalyzer.Api.Contracts;
using PortfolioAnalyzer.Api.Data;
using PortfolioAnalyzer.Api.Models;

namespace PortfolioAnalyzer.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HoldingsController(PortfolioDbContext dbContext) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HoldingResponse>>> GetAll(
        CancellationToken cancellationToken
    )
    {
        var holdings = await dbContext.Holdings
            .AsNoTracking()
            .OrderBy(holding => holding.Ticker)
            .Select(holding => ToResponse(holding))
            .ToListAsync(cancellationToken);

        return Ok(holdings);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<HoldingResponse>> GetById(
        Guid id,
        CancellationToken cancellationToken
    )
    {
        var holding = await dbContext.Holdings
            .AsNoTracking()
            .FirstOrDefaultAsync(holding => holding.Id == id, cancellationToken);

        return holding is null ? NotFound() : Ok(ToResponse(holding));
    }

    [HttpPost]
    public async Task<ActionResult<HoldingResponse>> Create(
        HoldingRequest request,
        CancellationToken cancellationToken
    )
    {
        var holding = new Holding
        {
            Id = Guid.NewGuid(),
            Ticker = request.Ticker.Trim().ToUpperInvariant(),
            Name = request.Name.Trim(),
            Value = request.Value,
        };

        dbContext.Holdings.Add(holding);
        await dbContext.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(
            nameof(GetById),
            new { id = holding.Id },
            ToResponse(holding)
        );
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<HoldingResponse>> Update(
        Guid id,
        HoldingRequest request,
        CancellationToken cancellationToken
    )
    {
        var holding = await dbContext.Holdings.FindAsync(
            [id],
            cancellationToken
        );

        if (holding is null)
        {
            return NotFound();
        }

        holding.Ticker = request.Ticker.Trim().ToUpperInvariant();
        holding.Name = request.Name.Trim();
        holding.Value = request.Value;

        await dbContext.SaveChangesAsync(cancellationToken);

        return Ok(ToResponse(holding));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        CancellationToken cancellationToken
    )
    {
        var holding = await dbContext.Holdings.FindAsync(
            [id],
            cancellationToken
        );

        if (holding is null)
        {
            return NotFound();
        }

        dbContext.Holdings.Remove(holding);
        await dbContext.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    private static HoldingResponse ToResponse(Holding holding) =>
        new(holding.Id, holding.Ticker, holding.Name, holding.Value);
}
