FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY HonestWork.Api/HonestWork.Api.csproj HonestWork.Api/
RUN dotnet restore HonestWork.Api/HonestWork.Api.csproj
COPY HonestWork.Api/ HonestWork.Api/
RUN dotnet publish HonestWork.Api/HonestWork.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app .
USER $APP_UID
# a new volume copies the owner of this folder, so the API can write its keys there
RUN mkdir -p /home/app/.aspnet/DataProtection-Keys
EXPOSE 8080
ENTRYPOINT ["dotnet", "HonestWork.Api.dll"]
