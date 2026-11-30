using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using PortfolioAnalyzer.Api.Contracts;

namespace PortfolioAnalyzer.Api.Tests;

public sealed class BulkHoldingImportApiTests
{
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task BulkImport_UpdatesExistingAndCreatesNewHoldings()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var existing = await CreateHoldingAsync(client);

        var response = await client.PostAsJsonAsync(
            "/api/holdings/bulk-import",
            new[]
            {
                new
                {
                    ticker = " vti ",
                    name = "Updated Total Market",
                    value = 150m,
                },
                new { ticker = "bnd", name = "Bond Market", value = 75m },
            }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<
            BulkHoldingImportResponse
        >(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(1, result.CreatedCount);
        Assert.Equal(1, result.UpdatedCount);
        Assert.Equal(2, result.Holdings.Count);

        var updated = Assert.Single(
            result.Holdings,
            holding => holding.Ticker == "VTI"
        );
        Assert.Equal(existing.Id, updated.Id);
        Assert.Equal("Updated Total Market", updated.Name);
        Assert.Equal(150m, updated.Value);

        var persisted = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.Equal(2, persisted!.Count);
        Assert.Contains(persisted, holding => holding.Ticker == "BND");
    }

    [Fact]
    public async Task BulkImport_WithDuplicateCsvTickers_ReturnsBadRequestWithoutChanges()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var existing = await CreateHoldingAsync(client);

        var response = await client.PostAsJsonAsync(
            "/api/holdings/bulk-import",
            new[]
            {
                new { ticker = "BND", name = "Bond Market", value = 75m },
                new { ticker = " bnd ", name = "Duplicate Bond", value = 90m },
            }
        );

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var persisted = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        var saved = Assert.Single(persisted!);
        Assert.Equal(existing.Id, saved.Id);
        Assert.Equal("VTI", saved.Ticker);
    }

    private static async Task<HoldingResponse> CreateHoldingAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = "VTI", name = "Total Stock Market", value = 100m }
        );
        response.EnsureSuccessStatusCode();

        return (await response.Content.ReadFromJsonAsync<HoldingResponse>(JsonOptions))!;
    }
}
