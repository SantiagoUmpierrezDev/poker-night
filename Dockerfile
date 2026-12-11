# Single image for Vercel's Container Runtime (or any Docker host): the API serves the built frontend.

FROM node:lts-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY backend/src/PokerNight.Api/PokerNight.Api.csproj PokerNight.Api/
RUN dotnet restore PokerNight.Api/PokerNight.Api.csproj
COPY backend/src/PokerNight.Api/ PokerNight.Api/
RUN dotnet publish PokerNight.Api/PokerNight.Api.csproj -c Release --no-restore -o /app /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app ./
COPY --from=web /web/dist ./wwwroot
# Vercel routes to port 80 unless PORT is set in the project; HTTPS ends at its proxy.
ENV PORT=80 \
    ASPNETCORE_FORWARDEDHEADERS_ENABLED=true \
    MIGRATE_ON_STARTUP=true \
    DOTNET_EnableDiagnostics=0
ENTRYPOINT ["dotnet", "PokerNight.Api.dll"]
