using Microsoft.EntityFrameworkCore;
using PortfolioAnalyzer.Api.Models;

namespace PortfolioAnalyzer.Api.Data;

public sealed class PortfolioDbContext(DbContextOptions<PortfolioDbContext> options)
    : DbContext(options)
{
    public DbSet<Holding> Holdings => Set<Holding>();

    public DbSet<AllocationTarget> AllocationTargets => Set<AllocationTarget>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Holding>(entity =>
        {
            entity.Property(holding => holding.Ticker).HasMaxLength(20).IsRequired();
            entity.Property(holding => holding.Name).HasMaxLength(120).IsRequired();
            entity.Property(holding => holding.Value).HasPrecision(18, 2);
        });

        modelBuilder.Entity<AllocationTarget>(entity =>
        {
            entity.HasKey(target => target.AssetClass);
            entity.Property(target => target.AssetClass).HasMaxLength(60).IsRequired();
            entity.Property(target => target.TargetPercentage).HasPrecision(5, 2);
        });
    }
}
