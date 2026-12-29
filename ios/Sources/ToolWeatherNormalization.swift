import Foundation

struct ToolWeatherLocation: Sendable {
    let name: String
    let region: String
    let country: String
    let lat: Double
    let lon: Double
    let timezone: String
    let locationId: String?
}

struct ToolQWeatherConfig: Sendable {
    let baseUrl: String
    let apiKey: String
}

/// Pure normalization, Vault config loading, and WMO/QWeather icon mapping
/// producing byte-consistent `qiban-widget/1` (`kind: "weather"`) JSON.
enum ToolWeatherNormalization {
    static func loadQWeatherConfig(
        stateReader: (String) -> String?,
        vaultResolver: ((String, URL) throws -> String)? = nil
    ) -> ToolQWeatherConfig? {
        guard let raw = stateReader("fritia_tool_config"),
              let root = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any] else {
            return nil
        }
        let section = (root["weather"] as? [String: Any]) ?? (root["qweather"] as? [String: Any])
        guard let section else { return nil }
        let providerPref = (section["provider"] as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
        if providerPref == "open-meteo" {
            return nil
        }
        let rawBase = ToolSearchFetchCodec.firstString(section, keys: ["baseUrl", "url", "serverUrl", "host"])
        let rawKey = ToolSearchFetchCodec.firstString(section, keys: ["apiKey", "api_key"])
        guard !rawBase.isEmpty, !rawKey.isEmpty else { return nil }
        let normalizedBase = rawBase.lowercased().hasPrefix("http") ? rawBase : "https://\(rawBase)"
        let cleanBase = normalizedBase.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard case .success(let baseURL) = ToolUrlGuard.validatePublicHttpURL(cleanBase),
              let testTarget = URL(string: "\(cleanBase)/v7/weather/now") else {
            return nil
        }
        let resolvedKey: String
        if rawKey.hasPrefix("qiban-vault:") {
            let resolve = vaultResolver ?? { token, url in
                let headers = try ChatModuleVault.headers(["X-Secret": token], url: url)
                return headers["X-Secret"] ?? ""
            }
            guard let plain = try? resolve(rawKey, testTarget), !plain.isEmpty else { return nil }
            resolvedKey = plain
        } else {
            resolvedKey = rawKey
        }
        let hostBase = baseURL.absoluteString.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        return ToolQWeatherConfig(baseUrl: hostBase, apiKey: resolvedKey)
    }

    static func normalizeOpenMeteo(
        forecastData: Data,
        location: ToolWeatherLocation,
        days: Int,
        elapsedMs: Int64,
        usedDeviceLocation: Bool,
        fallbackFrom: String?
    ) throws -> Data {
        guard let json = (try? JSONSerialization.jsonObject(with: forecastData)) as? [String: Any] else {
            throw CompanionError.message("Open-Meteo 返回格式无效。")
        }
        let tz = (json["timezone"] as? String) ?? location.timezone
        let currentObj = (json["current"] as? [String: Any]) ?? [:]
        let wCode = ToolSearchFetchCodec.extractInt(currentObj["weather_code"]) ?? 0
        let isDay = (ToolSearchFetchCodec.extractInt(currentObj["is_day"]) ?? 1) != 0
        let mappedCurrent = mapWmoCode(wCode, isDay: isDay)
        let current: [String: Any] = [
            "tempC": round1(ToolSearchFetchCodec.extractDouble(currentObj["temperature_2m"]) ?? 0),
            "feelsLikeC": round1(ToolSearchFetchCodec.extractDouble(currentObj["apparent_temperature"]) ?? 0),
            "humidity": ToolSearchFetchCodec.extractInt(currentObj["relative_humidity_2m"]) ?? 0,
            "windKmh": round1(ToolSearchFetchCodec.extractDouble(currentObj["wind_speed_10m"]) ?? 0),
            "weatherCode": wCode,
            "condition": mappedCurrent.condition,
            "icon": mappedCurrent.icon,
            "isDay": isDay,
            "observedAt": currentObj["time"] as? String ?? ""
        ]

        let hourlyObj = (json["hourly"] as? [String: Any]) ?? [:]
        let hTimes = hourlyObj["time"] as? [String] ?? []
        let hTemps = hourlyObj["temperature_2m"] as? [Any] ?? []
        let hProbs = hourlyObj["precipitation_probability"] as? [Any] ?? []
        let hCodes = hourlyObj["weather_code"] as? [Any] ?? []
        var hourly24: [[String: Any]] = []
        for idx in 0..<min(24, hTimes.count) {
            let code = idx < hCodes.count ? (ToolSearchFetchCodec.extractInt(hCodes[idx]) ?? 0) : 0
            let mapped = mapWmoCode(code, isDay: true)
            let temp = idx < hTemps.count ? round1(ToolSearchFetchCodec.extractDouble(hTemps[idx]) ?? 0) : 0
            let prob = idx < hProbs.count ? (ToolSearchFetchCodec.extractInt(hProbs[idx]) ?? 0) : 0
            hourly24.append([
                "time": hTimes[idx],
                "tempC": temp,
                "precipProb": prob,
                "weatherCode": code,
                "condition": mapped.condition,
                "icon": mapped.icon
            ])
        }

        let dailyObj = (json["daily"] as? [String: Any]) ?? [:]
        let dDates = dailyObj["time"] as? [String] ?? []
        let dMin = dailyObj["temperature_2m_min"] as? [Any] ?? []
        let dMax = dailyObj["temperature_2m_max"] as? [Any] ?? []
        let dProb = dailyObj["precipitation_probability_max"] as? [Any] ?? []
        let dUv = dailyObj["uv_index_max"] as? [Any] ?? []
        let dCodes = dailyObj["weather_code"] as? [Any] ?? []
        var daily: [[String: Any]] = []
        for idx in 0..<min(days, dDates.count) {
            let code = idx < dCodes.count ? (ToolSearchFetchCodec.extractInt(dCodes[idx]) ?? 0) : 0
            let mapped = mapWmoCode(code, isDay: true)
            let tMin = idx < dMin.count ? round1(ToolSearchFetchCodec.extractDouble(dMin[idx]) ?? 0) : 0
            let tMax = idx < dMax.count ? round1(ToolSearchFetchCodec.extractDouble(dMax[idx]) ?? 0) : 0
            let prob = idx < dProb.count ? (ToolSearchFetchCodec.extractInt(dProb[idx]) ?? 0) : 0
            let uv = idx < dUv.count ? round1(ToolSearchFetchCodec.extractDouble(dUv[idx]) ?? 0) : 0
            daily.append([
                "date": dDates[idx],
                "tempMinC": tMin,
                "tempMaxC": tMax,
                "precipProb": prob,
                "uvIndexMax": uv,
                "weatherCode": code,
                "condition": mapped.condition,
                "icon": mapped.icon
            ])
        }

        let updatedLoc = ToolWeatherLocation(
            name: location.name,
            region: location.region,
            country: location.country,
            lat: location.lat,
            lon: location.lon,
            timezone: tz,
            locationId: nil
        )
        return encodeWidget(
            provider: "open-meteo",
            location: updatedLoc,
            current: current,
            hourly24: hourly24,
            daily: daily,
            elapsedMs: elapsedMs,
            usedDeviceLocation: usedDeviceLocation,
            fallbackFrom: fallbackFrom
        )
    }

    static func normalizeQWeather(
        nowData: Data,
        hourlyData: Data,
        dailyData: Data,
        location: ToolWeatherLocation,
        days: Int,
        elapsedMs: Int64,
        usedDeviceLocation: Bool
    ) throws -> Data {
        guard let nowJson = (try? JSONSerialization.jsonObject(with: nowData)) as? [String: Any],
              (nowJson["code"] as? String) == "200",
              let nowObj = nowJson["now"] as? [String: Any] else {
            throw CompanionError.message("和风实况数据无效。")
        }
        let hourlyJson = (try? JSONSerialization.jsonObject(with: hourlyData)) as? [String: Any] ?? [:]
        let dailyJson = (try? JSONSerialization.jsonObject(with: dailyData)) as? [String: Any] ?? [:]

        let nowCode = ToolSearchFetchCodec.extractInt(nowObj["icon"]) ?? 100
        let nowIcon = mapQWeatherIcon(nowCode)
        let current: [String: Any] = [
            "tempC": round1(ToolSearchFetchCodec.extractDouble(nowObj["temp"]) ?? 0),
            "feelsLikeC": round1(ToolSearchFetchCodec.extractDouble(nowObj["feelsLike"]) ?? 0),
            "humidity": ToolSearchFetchCodec.extractInt(nowObj["humidity"]) ?? 0,
            "windKmh": round1(ToolSearchFetchCodec.extractDouble(nowObj["windSpeed"]) ?? 0),
            "weatherCode": nowCode,
            "condition": nowObj["text"] as? String ?? nowIcon.condition,
            "icon": nowIcon.icon,
            "isDay": nowCode < 150 || nowCode >= 200,
            "observedAt": nowObj["obsTime"] as? String ?? ""
        ]

        let rawHourly = (hourlyJson["hourly"] as? [[String: Any]]) ?? []
        let hourly24: [[String: Any]] = rawHourly.prefix(24).map { row in
            let code = ToolSearchFetchCodec.extractInt(row["icon"]) ?? 100
            let mapped = mapQWeatherIcon(code)
            return [
                "time": row["fxTime"] as? String ?? "",
                "tempC": round1(ToolSearchFetchCodec.extractDouble(row["temp"]) ?? 0),
                "precipProb": ToolSearchFetchCodec.extractInt(row["pop"]) ?? 0,
                "weatherCode": code,
                "condition": row["text"] as? String ?? mapped.condition,
                "icon": mapped.icon
            ]
        }

        let rawDaily = (dailyJson["daily"] as? [[String: Any]]) ?? []
        let daily: [[String: Any]] = rawDaily.prefix(days).map { row in
            let code = ToolSearchFetchCodec.extractInt(row["iconDay"]) ?? 100
            let mapped = mapQWeatherIcon(code)
            return [
                "date": row["fxDate"] as? String ?? "",
                "tempMinC": round1(ToolSearchFetchCodec.extractDouble(row["tempMin"]) ?? 0),
                "tempMaxC": round1(ToolSearchFetchCodec.extractDouble(row["tempMax"]) ?? 0),
                "precipProb": ToolSearchFetchCodec.extractInt(row["pop"]) ?? 0,
                "uvIndexMax": round1(ToolSearchFetchCodec.extractDouble(row["uvIndex"]) ?? 0),
                "weatherCode": code,
                "condition": row["textDay"] as? String ?? mapped.condition,
                "icon": mapped.icon
            ]
        }

        return encodeWidget(
            provider: "qweather",
            location: location,
            current: current,
            hourly24: hourly24,
            daily: daily,
            elapsedMs: elapsedMs,
            usedDeviceLocation: usedDeviceLocation,
            fallbackFrom: nil
        )
    }

    static func mapWmoCode(_ code: Int, isDay: Bool) -> (condition: String, icon: String) {
        switch code {
        case 0:
            return ("晴", isDay ? "clear-day" : "clear-night")
        case 1, 2:
            return ("多云", isDay ? "partly-cloudy" : "partly-cloudy-night")
        case 3:
            return ("阴", "cloudy")
        case 45, 48:
            return ("雾", "fog")
        case 51, 53, 55, 56, 57:
            return ("毛毛雨", "drizzle")
        case 61, 63, 65, 66, 67, 80, 81, 82:
            return ("雨", "rain")
        case 71, 73, 75, 77, 85, 86:
            return ("雪", "snow")
        case 95, 96, 99:
            return ("雷阵雨", "thunderstorm")
        default:
            return ("多云", "cloudy")
        }
    }

    static func mapQWeatherIcon(_ code: Int) -> (condition: String, icon: String) {
        switch code {
        case 100: return ("晴", "clear-day")
        case 150: return ("晴", "clear-night")
        case 101, 102, 103: return ("多云", "partly-cloudy")
        case 151, 152, 153: return ("多云", "partly-cloudy-night")
        case 104: return ("阴", "cloudy")
        case 300...304: return ("雷阵雨", "thunderstorm")
        case 305...399: return ("雨", "rain")
        case 400...499: return ("雪", "snow")
        case 500...515: return ("雾霾", "fog")
        default: return ("多云", "cloudy")
        }
    }

    private static func encodeWidget(
        provider: String,
        location: ToolWeatherLocation,
        current: [String: Any],
        hourly24: [[String: Any]],
        daily: [[String: Any]],
        elapsedMs: Int64,
        usedDeviceLocation: Bool,
        fallbackFrom: String?
    ) -> Data {
        let fallbackVal: Any = fallbackFrom ?? NSNull()
        let locDict: [String: Any] = [
            "name": location.name,
            "region": location.region,
            "country": location.country,
            "lat": round4(location.lat),
            "lon": round4(location.lon),
            "timezone": location.timezone
        ]
        let metaDict: [String: Any] = [
            "elapsedMs": max(0, elapsedMs),
            "fallbackFrom": fallbackVal,
            "usedDeviceLocation": usedDeviceLocation
        ]
        let payload: [String: Any] = [
            "ok": true,
            "schema": "qiban-widget/1",
            "kind": "weather",
            "provider": provider,
            "location": locDict,
            "current": current,
            "hourly24": hourly24,
            "daily": daily,
            "meta": metaDict
        ]
        return (try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys])) ?? Data("{}".utf8)
    }

    static func round1(_ value: Double) -> Double {
        (value * 10.0).rounded() / 10.0
    }

    static func round4(_ value: Double) -> Double {
        (value * 10_000.0).rounded() / 10_000.0
    }
}
