using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortfolioAnalyzer.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddAllocationTargets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AllocationTargets",
                columns: table => new
                {
                    AssetClass = table.Column<string>(type: "TEXT", maxLength: 60, nullable: false),
                    TargetPercentage = table.Column<decimal>(type: "TEXT", precision: 5, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AllocationTargets", x => x.AssetClass);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AllocationTargets");
        }
    }
}
