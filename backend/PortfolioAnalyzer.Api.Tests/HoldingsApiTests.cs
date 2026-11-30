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
    public async Task SearchFundCatalog_FindsExactTickerAmongPartialMatches()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/fund-catalog?query=EFA");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var entries = await response.Content.ReadFromJsonAsync<
            List<FundCatalogEntry>
        >(JsonOptions);
        var entry = Assert.Single(entries!, entry => entry.Ticker == "EFA");
        Assert.Equal("EFA", entry.Ticker);
        Assert.Equal("iShares", entry.Issuer);
        Assert.Equal("Developed international", entry.Region);
        Assert.StartsWith("https://", entry.SourceUrl);
    }

    [Fact]
    public async Task SearchFundCatalog_FindsFundsByStyle()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();

        var response = await client.GetAsync(
            "/api/fund-catalog?query=large-cap%20value"
        );

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var entries = await response.Content.ReadFromJsonAsync<
            List<FundCatalogEntry>
        >(JsonOptions);
        var entry = Assert.Single(entries!);
        Assert.Equal("VTV", entry.Ticker);
        Assert.Equal("U.S. large-cap value stocks", entry.Focus);
    }

    [Fact]
    public async Task SearchFundCatalog_FindsTreasuryFundByTicker()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/fund-catalog?query=SGOV");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var entries = await response.Content.ReadFromJsonAsync<
            List<FundCatalogEntry>
        >(JsonOptions);
        var entry = Assert.Single(entries!);
        Assert.Equal("iShares 0-3 Month Treasury Bond ETF", entry.Name);
        Assert.Equal("Fixed income", entry.AssetClass);
    }

    [Fact]
    public async Task SearchFundCatalog_FindsNewEntriesByTicker()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        var expectedEntries = new[]
        {
            ("AVDV", "Avantis International Small Cap Value ETF"),
            ("AVUV", "Avantis U.S. Small Cap Value ETF"),
            ("EWJ", "iShares MSCI Japan ETF"),
            ("IEFA", "iShares Core MSCI EAFE ETF"),
            ("IEMG", "iShares Core MSCI Emerging Markets ETF"),
            ("INDA", "iShares MSCI India ETF"),
            ("IXUS", "iShares Core MSCI Total International Stock ETF"),
            ("IWR", "iShares Russell Mid-Cap ETF"),
            ("MDYG", "SPDR S&P 400 Mid Cap Growth ETF"),
            ("SCHE", "Schwab Emerging Markets Equity ETF"),
            ("SCHF", "Schwab International Equity ETF"),
            ("SCHY", "Schwab International Dividend Equity ETF"),
            ("VEU", "Vanguard FTSE All-World ex-US ETF"),
            ("VSS", "Vanguard FTSE All-World ex-US Small-Cap ETF"),
        };

        foreach (var (ticker, name) in expectedEntries)
        {
            var response = await client.GetAsync(
                $"/api/fund-catalog?query={ticker}"
            );

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var entries = await response.Content.ReadFromJsonAsync<
                List<FundCatalogEntry>
            >(JsonOptions);
            var entry = Assert.Single(entries!);
            Assert.Equal(ticker, entry.Ticker);
            Assert.Equal(name, entry.Name);
        }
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
        Assert.NotNull(created.FundInfo);
        Assert.Equal("Equity", created.FundInfo.AssetClass);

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
    public async Task CreateHolding_WithDuplicateTicker_ReturnsConflict()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var existing = await CreateHoldingAsync(client);

        var response = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = " vti ", name = "Duplicate", value = 50m }
        );

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains(
            "Edit the existing holding instead",
            await response.Content.ReadAsStringAsync()
        );
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        var saved = Assert.Single(holdings!);
        Assert.Equal(existing.Id, saved.Id);
    }

    [Fact]
    public async Task CreateHolding_WithTickerOutsideCatalog_ReturnsWithoutFundInfo()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = "XYZ", name = "Custom fund", value = 100m }
        );

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = await response.Content.ReadFromJsonAsync<HoldingResponse>(
            JsonOptions
        );
        Assert.NotNull(created);
        Assert.Null(created.FundInfo);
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
    public async Task UpdateHolding_WithDuplicateTicker_ReturnsConflictButAllowsKeepingOwnTicker()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var existing = await CreateHoldingAsync(client);
        var secondResponse = await client.PostAsJsonAsync(
            "/api/holdings",
            new { ticker = "BND", name = "Bond Market", value = 50m }
        );
        var secondHolding = await secondResponse.Content.ReadFromJsonAsync<HoldingResponse>(
            JsonOptions
        );
        Assert.NotNull(secondHolding);

        var unchangedTickerResponse = await client.PutAsJsonAsync(
            $"/api/holdings/{existing.Id}",
            new { ticker = " vti ", name = "Updated Total Stock Market", value = 120m }
        );
        Assert.Equal(HttpStatusCode.OK, unchangedTickerResponse.StatusCode);

        var duplicateResponse = await client.PutAsJsonAsync(
            $"/api/holdings/{secondHolding.Id}",
            new { ticker = " VTI ", name = "Duplicate", value = 50m }
        );

        Assert.Equal(HttpStatusCode.Conflict, duplicateResponse.StatusCode);
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.Equal(
            new[] { "BND", "VTI" },
            holdings!.Select(holding => holding.Ticker).Order()
        );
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
    public async Task ImportHoldings_WithDuplicateTickers_ReturnsConflictWithoutImporting()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.PostAsJsonAsync(
            "/api/holdings/import",
            new[]
            {
                new { ticker = "VTI", name = "Total Stock Market", value = 100m },
                new { ticker = " vti ", name = "Duplicate", value = 50m },
            }
        );

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var holdings = await client.GetFromJsonAsync<List<HoldingResponse>>(
            "/api/holdings",
            JsonOptions
        );
        Assert.Empty(holdings!);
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
