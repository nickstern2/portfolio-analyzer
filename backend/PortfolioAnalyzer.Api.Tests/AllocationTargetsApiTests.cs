using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using PortfolioAnalyzer.Api.Contracts;

namespace PortfolioAnalyzer.Api.Tests;

public sealed class AllocationTargetsApiTests
{
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task GetAllocationTargets_WhenDatabaseIsEmpty_ReturnsEmptyList()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();

        var response = await client.GetAsync("/api/allocation-targets");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var targets = await response.Content.ReadFromJsonAsync<
            List<AllocationTargetResponse>
        >(JsonOptions);
        Assert.NotNull(targets);
        Assert.Empty(targets);
    }

    [Fact]
    public async Task ReplaceAllocationTargets_PersistsTargetsAndCanClearThem()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var requestedTargets = new[]
        {
            new { assetClass = "Equity", targetPercentage = 70m },
            new { assetClass = "Fixed income", targetPercentage = 30m },
        };

        var replaceResponse = await client.PutAsJsonAsync(
            "/api/allocation-targets",
            requestedTargets
        );

        Assert.Equal(HttpStatusCode.OK, replaceResponse.StatusCode);
        var replaced = await replaceResponse.Content.ReadFromJsonAsync<
            List<AllocationTargetResponse>
        >(JsonOptions);
        Assert.NotNull(replaced);
        Assert.Equal(
            new[] { "Equity", "Fixed income" },
            replaced.Select(target => target.AssetClass)
        );

        var persisted = await client.GetFromJsonAsync<
            List<AllocationTargetResponse>
        >("/api/allocation-targets", JsonOptions);
        Assert.Equal(replaced, persisted);

        var clearResponse = await client.PutAsJsonAsync(
            "/api/allocation-targets",
            Array.Empty<object>()
        );
        Assert.Equal(HttpStatusCode.OK, clearResponse.StatusCode);
        var cleared = await client.GetFromJsonAsync<
            List<AllocationTargetResponse>
        >("/api/allocation-targets", JsonOptions);
        Assert.Empty(cleared!);
    }

    [Fact]
    public async Task ReplaceAllocationTargets_WithInvalidSet_ReturnsBadRequestAndPreservesTargets()
    {
        using var factory = new HoldingsApiFactory();
        using var client = factory.CreateClient();
        await factory.InitializeDatabaseAsync();
        var original = new[]
        {
            new { assetClass = "Equity", targetPercentage = 100m },
        };
        var initialResponse = await client.PutAsJsonAsync(
            "/api/allocation-targets",
            original
        );
        Assert.Equal(HttpStatusCode.OK, initialResponse.StatusCode);

        var invalidRequests = new object[]
        {
            new[]
            {
                new { assetClass = "Equity", targetPercentage = 60m },
                new { assetClass = "Fixed income", targetPercentage = 30m },
            },
            new[]
            {
                new { assetClass = "Equity", targetPercentage = 50m },
                new { assetClass = "equity", targetPercentage = 50m },
            },
            new[]
            {
                new { assetClass = "Equity", targetPercentage = 50.005m },
                new { assetClass = "Fixed income", targetPercentage = 49.995m },
            },
        };

        foreach (var invalidRequest in invalidRequests)
        {
            var response = await client.PutAsJsonAsync(
                "/api/allocation-targets",
                invalidRequest
            );
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

            var persisted = await client.GetFromJsonAsync<
                List<AllocationTargetResponse>
            >("/api/allocation-targets", JsonOptions);
            var target = Assert.Single(persisted!);
            Assert.Equal("Equity", target.AssetClass);
            Assert.Equal(100m, target.TargetPercentage);
        }
    }
}
