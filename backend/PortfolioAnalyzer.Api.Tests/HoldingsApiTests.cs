using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using PortfolioAnalyzer.Api.Contracts;

namespace PortfolioAnalyzer.Api.Tests;

public sealed class HoldingsApiTests
{
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task GetHoldings_WhenDatabaseIsEmpty_ReturnsEmptyList()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.GetAsync("/api/holdings");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var holdings = await response.Content.ReadFromJsonAsync<
            List<HoldingResponse>
        >(JsonOptions);
        Assert.NotNull(holdings);
        Assert.Empty(holdings);
    }

    [Fact]
    public async Task CreateHolding_NormalizesTickerAndPersistsHolding()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = " vti ", name = "Total Stock Market", value = 125.50m }
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<HoldingResponse>(
            JsonOptions
        );
        Assert.NotNull(created);
        Assert.NotEqual(Guid.Empty, created.Id);
        Assert.Equal("VTI", created.Ticker);

        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        var saved = Assert.Single(holdings!);
        Assert.Equal(created.Id, saved.Id);
        Assert.Equal(125.50m, saved.Value);
        var fetched = await client.GetFromJsonAsync<HoldingResponse>(
            $"/api/holdings/{created.Id}",
            JsonOptions
        );
        Assert.Equal(created, fetched);
    }

    [Fact]
    public async Task UpdateAndDeleteHolding_ChangesPersistedRecord()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var holding = await CreateHoldingAsync(client);

        var updateResponse = await client.PutAsJsonAsync(
            $"/api/holdings/{holding.Id}",
            new { ticker = " bnd ", name = "Bond Market", value = 210m }
        );

        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<HoldingResponse>(
            JsonOptions
        );
        Assert.NotNull(updated);
        Assert.Equal("BND", updated.Ticker);
        Assert.Equal("Bond Market", updated.Name);
        Assert.Equal(210m, updated.Value);

        var deleteResponse = await client.DeleteAsync($"/api/holdings/{holding.Id}");

        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.NotNull(holdings);
        Assert.Empty(holdings);
    }

    [Fact]
    public async Task CreateHolding_WithNegativeValue_ReturnsBadRequest()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = "VTI", name = "Total Stock Market", value = -1m }
        );

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.NotNull(holdings);
        Assert.Empty(holdings);
    }

    [Fact]
    public async Task ImportHoldings_WhenDatabaseIsEmpty_ImportsAllRows()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings/import",
            new[]
            {
                new { ticker = " vti ", name = "Total Stock Market", value = 100m },
                new { ticker = "bnd", name = "Bond Market", value = 50m },
            }
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var imported = await response.Content.ReadFromJsonAsync<List<HoldingResponse>>(
            JsonOptions
        );
        Assert.NotNull(imported);
        Assert.Equal(2, imported.Count);
        Assert.Equal(new[] { "BND", "VTI" }, imported.Select(h => h.Ticker).Order());
        Assert.All(imported, holding => Assert.NotEqual(Guid.Empty, holding.Id));
        var saved = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.NotNull(saved);
        Assert.Equal(2, saved.Count);
    }

    [Fact]
    public async Task ImportHoldings_WhenDatabaseAlreadyHasRows_ReturnsConflictAndPreservesRows()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var original = await CreateHoldingAsync(client);

        var response = await client.PostAsJsonAsync(
            "/api/holdings/import",
            new[] { new { ticker = "BND", name = "Bond Market", value = 50m } }
        );

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        var saved = Assert.Single(holdings!);
        Assert.Equal(original.Id, saved.Id);
        Assert.Equal(original.Ticker, saved.Ticker);
    }

    [Fact]
    public async Task ImportHoldings_WithEmptyList_ReturnsBadRequest()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings/import",
            Array.Empty<object>()
        );

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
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
