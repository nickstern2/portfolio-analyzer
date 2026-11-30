using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PortfolioAnalyzer.Api.Contracts;
using PortfolioAnalyzer.Api.Data;
using PortfolioAnalyzer.Api.Models;

namespace PortfolioAnalyzer.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HoldingsController(
    PortfolioDbContext dbContext,
    FundCatalogService fundCatalog
) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HoldingResponse>>> GetAll(
        CancellationToken cancellationToken
    )
    {
        var holdings = await dbContext.Holdings
            .AsNoTracking()
            .OrderBy(holding => holding.Ticker)
            .ToListAsync(cancellationToken);

        return Ok(holdings.Select(ToResponse).ToArray());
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
        var ticker = NormalizeTicker(request.Ticker);
        if (
            await dbContext.Holdings.AnyAsync(
                holding => holding.Ticker.Trim().ToUpper() == ticker,
                cancellationToken
            )
        )
        {
            return Conflict(DuplicateTickerMessage(ticker));
        }

        var holding = ToEntity(request);

        dbContext.Holdings.Add(holding);
        await dbContext.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(
            nameof(GetById),
            new { id = holding.Id },
            ToResponse(holding)
        );
    }

    [HttpPost("import")]
    public async Task<ActionResult<IReadOnlyList<HoldingResponse>>> Import(
        List<HoldingRequest> requests,
        CancellationToken cancellationToken
    )
    {
        if (requests.Count == 0)
        {
            return BadRequest("At least one holding is required.");
        }

        var tickers = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var request in requests)
        {
            var ticker = NormalizeTicker(request.Ticker);
            if (!tickers.Add(ticker))
            {
                return Conflict(
                    $"Ticker '{ticker}' appears more than once in the import."
                );
            }
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            cancellationToken
        );

        if (await dbContext.Holdings.AnyAsync(cancellationToken))
        {
            return Conflict("Holdings can only be imported into an empty portfolio.");
        }

        var holdings = requests.Select(ToEntity).ToList();
        dbContext.Holdings.AddRange(holdings);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(holdings.Select(ToResponse).ToArray());
    }

    [HttpPost("bulk-import")]
    public async Task<ActionResult<BulkHoldingImportResponse>> BulkImport(
        List<HoldingRequest> requests,
        CancellationToken cancellationToken
    )
    {
        if (requests.Count == 0)
        {
            return BadRequest("At least one holding is required.");
        }

        var requestedTickers = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var request in requests)
        {
            var ticker = NormalizeTicker(request.Ticker);
            if (!requestedTickers.Add(ticker))
            {
                return BadRequest(
                    $"Ticker '{ticker}' appears more than once in the import."
                );
            }
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            cancellationToken
        );
        var existingHoldings = await dbContext.Holdings.ToListAsync(cancellationToken);
        var holdingsByTicker = new Dictionary<string, Holding>(
            StringComparer.OrdinalIgnoreCase
        );

        foreach (var existingHolding in existingHoldings)
        {
            var ticker = NormalizeTicker(existingHolding.Ticker);
            if (!holdingsByTicker.TryAdd(ticker, existingHolding))
            {
                return Conflict(
                    $"The portfolio already contains duplicate ticker '{ticker}'."
                );
            }
        }

        var importedHoldings = new List<Holding>(requests.Count);
        var createdCount = 0;
        var updatedCount = 0;

        foreach (var request in requests)
        {
            var ticker = NormalizeTicker(request.Ticker);
            if (holdingsByTicker.TryGetValue(ticker, out var existingHolding))
            {
                existingHolding.Name = request.Name.Trim();
                existingHolding.Value = request.Value;
                importedHoldings.Add(existingHolding);
                updatedCount++;
                continue;
            }

            var newHolding = ToEntity(request);
            dbContext.Holdings.Add(newHolding);
            holdingsByTicker.Add(ticker, newHolding);
            importedHoldings.Add(newHolding);
            createdCount++;
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(
            new BulkHoldingImportResponse(
                createdCount,
                updatedCount,
                importedHoldings.Select(ToResponse).ToArray()
            )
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

        var ticker = NormalizeTicker(request.Ticker);
        if (
            await dbContext.Holdings.AnyAsync(
                existingHolding =>
                    existingHolding.Id != id
                    && existingHolding.Ticker.Trim().ToUpper() == ticker,
                cancellationToken
            )
        )
        {
            return Conflict(DuplicateTickerMessage(ticker));
        }

        holding.Ticker = ticker;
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

    private HoldingResponse ToResponse(Holding holding) =>
        new(
            holding.Id,
            holding.Ticker,
            holding.Name,
            holding.Value,
            fundCatalog.FindByTicker(holding.Ticker)
        );

    private static string NormalizeTicker(string ticker) =>
        ticker.Trim().ToUpperInvariant();

    private static string DuplicateTickerMessage(string ticker) =>
        $"A holding with ticker '{ticker}' already exists. Edit the existing holding instead.";

    private static Holding ToEntity(HoldingRequest request) =>
        new()
        {
            Id = Guid.NewGuid(),
            Ticker = NormalizeTicker(request.Ticker),
            Name = request.Name.Trim(),
            Value = request.Value,
        };
}
