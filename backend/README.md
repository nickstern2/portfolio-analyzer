# Portfolio Analyzer API

The API is an ASP.NET Core Web API targeting .NET 10. It stores holdings in a local SQLite database.

From `backend/PortfolioAnalyzer.Api`, restore the project and EF tool, then create the database:

```sh
dotnet restore
dotnet tool restore
dotnet tool run dotnet-ef database update
dotnet run --launch-profile http
```

The API listens at `http://localhost:5258`. In Development, its OpenAPI document is available at `/openapi/v1.json`.

The holdings endpoints are:

- `GET /api/holdings`
- `GET /api/holdings/{id}`
- `POST /api/holdings`
- `POST /api/holdings/import` (one-time import into an empty database)
- `PUT /api/holdings/{id}`
- `DELETE /api/holdings/{id}`

The React app connects to this API at `http://localhost:5258` by default. On its first successful load, it imports the existing browser holdings if the API database is empty. If the database already contains holdings, those are treated as authoritative and the browser copy is left untouched. The migration runs once per browser.

To point the frontend at another API URL, set `VITE_API_BASE_URL` before starting Vite.

Run the API integration tests from the repository root with:

```sh
dotnet test backend/PortfolioAnalyzer.Api.Tests/PortfolioAnalyzer.Api.Tests.csproj
```

Each test uses a separate temporary SQLite database and applies the committed migrations.
