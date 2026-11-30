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
- `PUT /api/holdings/{id}`
- `DELETE /api/holdings/{id}`

The React app still uses browser storage; connecting it to this API is a separate integration step.
