import Foundation
import CoreLocation

/// Official structured weather data proxy outputting `qiban-widget/1` (`kind: "weather"`).
/// Defaults to keyless Open-Meteo; upgrades seamlessly to QWeather when configured
/// inside Vault-protected `fritia_tool_config`, with automatic fallback to Open-Meteo.
final class ToolWeatherService: @unchecked Sendable {
    typealias ConfigProvider = @Sendable () -> ToolQWeatherConfig?
    typealias DeviceLocationProvider = @Sendable () async -> (lat: Double, lon: Double)?

    private struct WeatherRequestSpec: Sendable {
        let city: String
        let lat: Double?
        let lon: Double?
        let days: Int
        let useDeviceLocation: Bool
        let lang: String
    }

    private let transport: ToolHttpTransport
    private let configProvider: ConfigProvider
    private let locationProvider: DeviceLocationProvider

    init(
        transport: ToolHttpTransport = DefaultToolHttpTransport(),
        configProvider: @escaping ConfigProvider = { nil },
        locationProvider: @escaping DeviceLocationProvider = ToolWeatherService.readCachedLocationIfAuthorized
    ) {
        self.transport = transport
        self.configProvider = configProvider
        self.locationProvider = locationProvider
    }

    static func readCachedLocationIfAuthorized() async -> (lat: Double, lon: Double)? {
        let requester = await MainActor.run { ToolLocationRequester() }
        return await requester.requestCoordinate(timeoutSeconds: 6.0)
    }

    func handleWeather(reqBody: Data) async -> (String, Data) {
        let startMs = currentTimeMs()
        let spec: WeatherRequestSpec
        switch parseRequestSpec(reqBody) {
        case .success(let value):
            spec = value
        case .failure(let err):
            return errorJSON("400 Bad Request", err.message)
        }

        var lat = spec.lat
        var lon = spec.lon
        var usedDeviceLocation = false
        if (lat == nil || lon == nil) && spec.useDeviceLocation {
            if let coord = await locationProvider() {
                lat = coord.lat
                lon = coord.lon
                usedDeviceLocation = true
            }
        }
        if let la = lat, let lo = lon {
            guard la >= -90 && la <= 90 && lo >= -180 && lo <= 180 else {
                return errorJSON("400 Bad Request", "invalid lat/lon coordinates")
            }
        } else if spec.city.isEmpty {
            let msg = spec.useDeviceLocation
                ? "未获得设备定位授权或定位超时，请提供具体城市名称（如「上海」「威海荣成」）。"
                : "missing city or lat/lon"
            return errorJSON("400 Bad Request", msg)
        }

        var fallbackFrom: String?
        if let qw = configProvider() {
            if let qwData = try? await fetchQWeather(
                config: qw,
                city: spec.city,
                lat: lat,
                lon: lon,
                days: spec.days,
                lang: spec.lang,
                startMs: startMs,
                usedDeviceLocation: usedDeviceLocation
            ) {
                return ("200 OK", qwData)
            }
            fallbackFrom = "qweather"
        }

        do {
            let omData = try await fetchOpenMeteo(
                city: spec.city,
                lat: lat,
                lon: lon,
                days: spec.days,
                lang: spec.lang,
                startMs: startMs,
                usedDeviceLocation: usedDeviceLocation,
                fallbackFrom: fallbackFrom
            )
            return ("200 OK", omData)
        } catch {
            return errorJSON("502 Bad Gateway", error.localizedDescription)
        }
    }

    private func fetchOpenMeteo(
        city: String,
        lat: Double?,
        lon: Double?,
        days: Int,
        lang: String,
        startMs: Int64,
        usedDeviceLocation: Bool,
        fallbackFrom: String?
    ) async throws -> Data {
        let loc: ToolWeatherLocation
        if let la = lat, let lo = lon {
            let label = city.isEmpty ? String(format: "%.2f, %.2f", la, lo) : city
            loc = ToolWeatherLocation(name: label, region: "", country: "", lat: la, lon: lo, timezone: "auto", locationId: nil)
        } else {
            loc = try await geocodeOpenMeteo(city: city, lang: lang)
        }

        var comps = URLComponents(string: "https://api.open-meteo.com/v1/forecast")!
        comps.queryItems = [
            URLQueryItem(name: "latitude", value: formatCoord(loc.lat)),
            URLQueryItem(name: "longitude", value: formatCoord(loc.lon)),
            URLQueryItem(name: "current", value: "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day"),
            URLQueryItem(name: "hourly", value: "temperature_2m,precipitation_probability,weather_code"),
            URLQueryItem(name: "daily", value: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max"),
            URLQueryItem(name: "forecast_days", value: String(days)),
            URLQueryItem(name: "timezone", value: "auto")
        ]
        guard let url = comps.url else {
            throw CompanionError.message("天气查询地址无效。")
        }
        let data = try await getRawData(url: url, headers: [:])
        return try ToolWeatherNormalization.normalizeOpenMeteo(
            forecastData: data,
            location: loc,
            days: days,
            elapsedMs: currentTimeMs() - startMs,
            usedDeviceLocation: usedDeviceLocation,
            fallbackFrom: fallbackFrom
        )
    }

    private func geocodeOpenMeteo(city: String, lang: String) async throws -> ToolWeatherLocation {
        let candidates = ToolWeatherGeoHelper.buildGeocodeCandidates(city)
        for cand in candidates {
            var comps = URLComponents(string: "https://geocoding-api.open-meteo.com/v1/search")!
            comps.queryItems = [
                URLQueryItem(name: "name", value: cand.query),
                URLQueryItem(name: "count", value: "1"),
                URLQueryItem(name: "language", value: lang.isEmpty ? "zh" : lang),
                URLQueryItem(name: "format", value: "json")
            ]
            guard let url = comps.url,
                  let data = try? await getRawData(url: url, headers: [:]),
                  let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let rows = json["results"] as? [[String: Any]],
                  let first = rows.first,
                  let la = ToolSearchFetchCodec.extractDouble(first["latitude"]),
                  let lo = ToolSearchFetchCodec.extractDouble(first["longitude"]) else {
                continue
            }
            let matched = first["name"] as? String ?? cand.query
            let displayName = cand.isPrefectureFallback ? "\(matched)（原查：\(city)）" : matched
            return ToolWeatherLocation(
                name: displayName,
                region: first["admin1"] as? String ?? "",
                country: first["country"] as? String ?? "",
                lat: la,
                lon: lo,
                timezone: first["timezone"] as? String ?? "auto",
                locationId: nil
            )
        }
        throw CompanionError.message("未找到城市：\(city)")
    }

    private func fetchQWeather(
        config: ToolQWeatherConfig,
        city: String,
        lat: Double?,
        lon: Double?,
        days: Int,
        lang: String,
        startMs: Int64,
        usedDeviceLocation: Bool
    ) async throws -> Data {
        let headers = ["X-QW-Api-Key": config.apiKey]
        let loc: ToolWeatherLocation
        if let la = lat, let lo = lon {
            let coordParam = "\(formatCoord(lo)),\(formatCoord(la))"
            let label = city.isEmpty ? String(format: "%.2f, %.2f", la, lo) : city
            loc = ToolWeatherLocation(name: label, region: "", country: "", lat: la, lon: lo, timezone: "auto", locationId: coordParam)
        } else {
            var geoComps = URLComponents(string: "\(config.baseUrl)/geo/v2/city/lookup")!
            geoComps.queryItems = [
                URLQueryItem(name: "location", value: city),
                URLQueryItem(name: "number", value: "1"),
                URLQueryItem(name: "lang", value: lang.isEmpty ? "zh" : lang)
            ]
            guard let geoURL = geoComps.url else {
                throw CompanionError.message("和风地理查询地址无效。")
            }
            let geoData = try await getRawData(url: geoURL, headers: headers)
            guard let geoJson = (try? JSONSerialization.jsonObject(with: geoData)) as? [String: Any],
                  (geoJson["code"] as? String) == "200",
                  let list = geoJson["location"] as? [[String: Any]],
                  let first = list.first,
                  let la = ToolSearchFetchCodec.extractDouble(first["lat"]),
                  let lo = ToolSearchFetchCodec.extractDouble(first["lon"]) else {
                throw CompanionError.message("和风城市查询失败。")
            }
            let idVal = (first["id"] as? String) ?? "\(formatCoord(lo)),\(formatCoord(la))"
            loc = ToolWeatherLocation(
                name: first["name"] as? String ?? city,
                region: first["adm1"] as? String ?? "",
                country: first["country"] as? String ?? "",
                lat: la,
                lon: lo,
                timezone: first["tz"] as? String ?? "auto",
                locationId: idVal
            )
        }

        let locParam = loc.locationId ?? "\(formatCoord(loc.lon)),\(formatCoord(loc.lat))"
        let dailyPath = days <= 3 ? "3d" : "7d"
        guard let nowURL = URL(string: "\(config.baseUrl)/v7/weather/now?location=\(locParam)&lang=\(lang)"),
              let hourlyURL = URL(string: "\(config.baseUrl)/v7/weather/24h?location=\(locParam)&lang=\(lang)"),
              let dailyURL = URL(string: "\(config.baseUrl)/v7/weather/\(dailyPath)?location=\(locParam)&lang=\(lang)") else {
            throw CompanionError.message("和风天气地址无效。")
        }

        async let nowData = getRawData(url: nowURL, headers: headers)
        async let hourlyData = getRawData(url: hourlyURL, headers: headers)
        async let dailyData = getRawData(url: dailyURL, headers: headers)
        let (nData, hData, dData) = try await (nowData, hourlyData, dailyData)
        return try ToolWeatherNormalization.normalizeQWeather(
            nowData: nData,
            hourlyData: hData,
            dailyData: dData,
            location: loc,
            days: days,
            elapsedMs: currentTimeMs() - startMs,
            usedDeviceLocation: usedDeviceLocation
        )
    }

    private func getRawData(url: URL, headers: [String: String]) async throws -> Data {
        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 12
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        for (k, v) in headers {
            req.setValue(v, forHTTPHeaderField: k)
        }
        let resp = try await transport.send(req, maxBytes: 1_048_576)
        guard (200..<300).contains(resp.statusCode) else {
            throw CompanionError.message("天气接口返回异常 HTTP \(resp.statusCode)")
        }
        return resp.data
    }

    private func parseRequestSpec(_ reqBody: Data) -> Result<WeatherRequestSpec, ToolRequestParseError> {
        let source = reqBody.isEmpty ? Data("{}".utf8) : reqBody
        guard let obj = (try? JSONSerialization.jsonObject(with: source)) as? [String: Any] else {
            return .failure(ToolRequestParseError(message: "invalid json body"))
        }
        let city = (obj["city"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let lat = ToolSearchFetchCodec.extractDouble(obj["lat"])
        let lon = ToolSearchFetchCodec.extractDouble(obj["lon"])
        let days = max(1, min(14, ToolSearchFetchCodec.extractInt(obj["days"]) ?? 7))
        let useLoc: Bool
        if let b = obj["useDeviceLocation"] as? Bool {
            useLoc = b
        } else if let n = obj["useDeviceLocation"] as? NSNumber {
            useLoc = n.boolValue
        } else {
            useLoc = false
        }
        let lang = (obj["lang"] as? String ?? "zh").trimmingCharacters(in: .whitespacesAndNewlines)
        return .success(WeatherRequestSpec(
            city: city,
            lat: lat,
            lon: lon,
            days: days,
            useDeviceLocation: useLoc,
            lang: lang
        ))
    }

    private func formatCoord(_ value: Double) -> String {
        String(format: "%.4f", value)
    }

    private func currentTimeMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000.0)
    }

    private func errorJSON(_ status: String, _ message: String) -> (String, Data) {
        let data = (try? JSONSerialization.data(withJSONObject: ["ok": false, "error": message], options: [.sortedKeys]))
            ?? Data(#"{"ok":false}"#.utf8)
        return (status, data)
    }
}
