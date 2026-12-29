package com.qiban.companion;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) weather config parser, WMO/QWeather icon mapper,
 * and {@code qiban-widget/1} ({@code kind: "weather"}) normalizer aligned with iOS.
 */
final class ToolWeatherNormalization {
    private ToolWeatherNormalization() {}

    static final class WeatherLocation {
        final String name;
        final String region;
        final String country;
        final double lat;
        final double lon;
        final String timezone;
        final String locationId;

        WeatherLocation(String name, String region, String country, double lat, double lon, String timezone, String locationId) {
            this.name = name == null ? "" : name;
            this.region = region == null ? "" : region;
            this.country = country == null ? "" : country;
            this.lat = lat;
            this.lon = lon;
            this.timezone = timezone == null ? "auto" : timezone;
            this.locationId = locationId;
        }
    }

    static final class QWeatherConfig {
        final String baseUrl;
        final String apiKey;

        QWeatherConfig(String baseUrl, String apiKey) {
            this.baseUrl = baseUrl;
            this.apiKey = apiKey;
        }
    }

    static final class ConditionIcon {
        final String condition;
        final String icon;

        ConditionIcon(String condition, String icon) {
            this.condition = condition;
            this.icon = icon;
        }
    }

    static QWeatherConfig loadQWeatherConfig(
            ToolKeyPoolLoader.StateReader stateReader,
            ToolKeyPoolLoader.VaultResolver vaultResolver
    ) {
        String raw = stateReader != null ? stateReader.read("fritia_tool_config") : null;
        if (raw == null || raw.trim().isEmpty()) {
            return null;
        }
        try {
            JSONObject root = new JSONObject(raw);
            JSONObject section = root.optJSONObject("weather");
            if (section == null) {
                section = root.optJSONObject("qweather");
            }
            if (section == null) {
                return null;
            }
            String pref = section.optString("provider", "").trim().toLowerCase(Locale.ROOT);
            if ("open-meteo".equals(pref)) {
                return null;
            }
            String rawBase = ToolSearchFetchCodec.firstString(section, "baseUrl", "url", "serverUrl", "host");
            String rawKey = ToolSearchFetchCodec.firstString(section, "apiKey", "api_key");
            if (rawBase.isEmpty() || rawKey.isEmpty()) {
                return null;
            }
            String normalized = rawBase.toLowerCase(Locale.ROOT).startsWith("http")
                    ? rawBase
                    : ("https://" + rawBase);
            String cleanBase = normalized.replaceAll("/+$", "");
            ToolUrlGuard.validatePublicHttpUrl(cleanBase);
            String resolvedKey = rawKey;
            if (rawKey.startsWith("qiban-vault:")) {
                if (vaultResolver == null) {
                    return null;
                }
                resolvedKey = vaultResolver.resolve(rawKey, cleanBase + "/v7/weather/now");
            }
            if (resolvedKey == null || resolvedKey.trim().isEmpty()) {
                return null;
            }
            return new QWeatherConfig(cleanBase, resolvedKey.trim());
        } catch (Exception e) {
            return null;
        }
    }

    static JSONObject normalizeOpenMeteo(
            byte[] forecastBytes,
            WeatherLocation loc,
            int days,
            long elapsedMs,
            boolean usedDeviceLocation,
            String fallbackFrom
    ) throws Exception {
        JSONObject json = new JSONObject(new String(forecastBytes, StandardCharsets.UTF_8));
        String tz = json.optString("timezone", loc.timezone);
        JSONObject curObj = json.optJSONObject("current");
        if (curObj == null) {
            curObj = new JSONObject();
        }
        int wCode = ToolSearchFetchCodec.optInt(curObj, 0, "weather_code");
        boolean isDay = ToolSearchFetchCodec.optInt(curObj, 1, "is_day") != 0;
        ConditionIcon curMapped = mapWmoCode(wCode, isDay);
        JSONObject current = new JSONObject()
                .put("tempC", round1(ToolSearchFetchCodec.optDouble(curObj, 0.0, "temperature_2m")))
                .put("feelsLikeC", round1(ToolSearchFetchCodec.optDouble(curObj, 0.0, "apparent_temperature")))
                .put("humidity", ToolSearchFetchCodec.optInt(curObj, 0, "relative_humidity_2m"))
                .put("windKmh", round1(ToolSearchFetchCodec.optDouble(curObj, 0.0, "wind_speed_10m")))
                .put("weatherCode", wCode)
                .put("condition", curMapped.condition)
                .put("icon", curMapped.icon)
                .put("isDay", isDay)
                .put("observedAt", curObj.optString("time", ""));

        JSONObject hObj = json.optJSONObject("hourly");
        JSONArray hTimes = hObj != null ? hObj.optJSONArray("time") : null;
        JSONArray hTemps = hObj != null ? hObj.optJSONArray("temperature_2m") : null;
        JSONArray hProbs = hObj != null ? hObj.optJSONArray("precipitation_probability") : null;
        JSONArray hCodes = hObj != null ? hObj.optJSONArray("weather_code") : null;
        JSONArray hourly24 = new JSONArray();
        int hCount = hTimes != null ? Math.min(24, hTimes.length()) : 0;
        for (int i = 0; i < hCount; i++) {
            int code = hCodes != null ? hCodes.optInt(i, 0) : 0;
            ConditionIcon mapped = mapWmoCode(code, true);
            hourly24.put(new JSONObject()
                    .put("time", hTimes.optString(i, ""))
                    .put("tempC", hTemps != null ? round1(hTemps.optDouble(i, 0.0)) : 0.0)
                    .put("precipProb", hProbs != null ? hProbs.optInt(i, 0) : 0)
                    .put("weatherCode", code)
                    .put("condition", mapped.condition)
                    .put("icon", mapped.icon));
        }

        JSONObject dObj = json.optJSONObject("daily");
        JSONArray dDates = dObj != null ? dObj.optJSONArray("time") : null;
        JSONArray dMin = dObj != null ? dObj.optJSONArray("temperature_2m_min") : null;
        JSONArray dMax = dObj != null ? dObj.optJSONArray("temperature_2m_max") : null;
        JSONArray dProb = dObj != null ? dObj.optJSONArray("precipitation_probability_max") : null;
        JSONArray dUv = dObj != null ? dObj.optJSONArray("uv_index_max") : null;
        JSONArray dCodes = dObj != null ? dObj.optJSONArray("weather_code") : null;
        JSONArray daily = new JSONArray();
        int dCount = dDates != null ? Math.min(days, dDates.length()) : 0;
        for (int i = 0; i < dCount; i++) {
            int code = dCodes != null ? dCodes.optInt(i, 0) : 0;
            ConditionIcon mapped = mapWmoCode(code, true);
            daily.put(new JSONObject()
                    .put("date", dDates.optString(i, ""))
                    .put("tempMinC", dMin != null ? round1(dMin.optDouble(i, 0.0)) : 0.0)
                    .put("tempMaxC", dMax != null ? round1(dMax.optDouble(i, 0.0)) : 0.0)
                    .put("precipProb", dProb != null ? dProb.optInt(i, 0) : 0)
                    .put("uvIndexMax", dUv != null ? round1(dUv.optDouble(i, 0.0)) : 0.0)
                    .put("weatherCode", code)
                    .put("condition", mapped.condition)
                    .put("icon", mapped.icon));
        }

        WeatherLocation updatedLoc = new WeatherLocation(loc.name, loc.region, loc.country, loc.lat, loc.lon, tz, null);
        return buildWidget("open-meteo", updatedLoc, current, hourly24, daily, elapsedMs, usedDeviceLocation, fallbackFrom);
    }

    static JSONObject normalizeQWeather(
            byte[] nowBytes,
            byte[] hourlyBytes,
            byte[] dailyBytes,
            WeatherLocation loc,
            int days,
            long elapsedMs,
            boolean usedDeviceLocation
    ) throws Exception {
        JSONObject nowJson = new JSONObject(new String(nowBytes, StandardCharsets.UTF_8));
        if (!"200".equals(nowJson.optString("code", "")) || nowJson.optJSONObject("now") == null) {
            throw new IllegalStateException("invalid QWeather now response");
        }
        JSONObject nowObj = nowJson.getJSONObject("now");
        int nowCode = ToolSearchFetchCodec.optInt(nowObj, 100, "icon");
        ConditionIcon nowIcon = mapQWeatherIcon(nowCode);
        JSONObject current = new JSONObject()
                .put("tempC", round1(ToolSearchFetchCodec.optDouble(nowObj, 0.0, "temp")))
                .put("feelsLikeC", round1(ToolSearchFetchCodec.optDouble(nowObj, 0.0, "feelsLike")))
                .put("humidity", ToolSearchFetchCodec.optInt(nowObj, 0, "humidity"))
                .put("windKmh", round1(ToolSearchFetchCodec.optDouble(nowObj, 0.0, "windSpeed")))
                .put("weatherCode", nowCode)
                .put("condition", nowObj.optString("text", nowIcon.condition))
                .put("icon", nowIcon.icon)
                .put("isDay", nowCode < 150 || nowCode >= 200)
                .put("observedAt", nowObj.optString("obsTime", ""));

        JSONObject hourlyJson = new JSONObject(new String(hourlyBytes, StandardCharsets.UTF_8));
        JSONArray rawHourly = hourlyJson.optJSONArray("hourly");
        JSONArray hourly24 = new JSONArray();
        if (rawHourly != null) {
            int count = Math.min(24, rawHourly.length());
            for (int i = 0; i < count; i++) {
                JSONObject row = rawHourly.optJSONObject(i);
                if (row == null) {
                    continue;
                }
                int code = ToolSearchFetchCodec.optInt(row, 100, "icon");
                ConditionIcon mapped = mapQWeatherIcon(code);
                hourly24.put(new JSONObject()
                        .put("time", row.optString("fxTime", ""))
                        .put("tempC", round1(ToolSearchFetchCodec.optDouble(row, 0.0, "temp")))
                        .put("precipProb", ToolSearchFetchCodec.optInt(row, 0, "pop"))
                        .put("weatherCode", code)
                        .put("condition", row.optString("text", mapped.condition))
                        .put("icon", mapped.icon));
            }
        }

        JSONObject dailyJson = new JSONObject(new String(dailyBytes, StandardCharsets.UTF_8));
        JSONArray rawDaily = dailyJson.optJSONArray("daily");
        JSONArray daily = new JSONArray();
        if (rawDaily != null) {
            int count = Math.min(days, rawDaily.length());
            for (int i = 0; i < count; i++) {
                JSONObject row = rawDaily.optJSONObject(i);
                if (row == null) {
                    continue;
                }
                int code = ToolSearchFetchCodec.optInt(row, 100, "iconDay");
                ConditionIcon mapped = mapQWeatherIcon(code);
                daily.put(new JSONObject()
                        .put("date", row.optString("fxDate", ""))
                        .put("tempMinC", round1(ToolSearchFetchCodec.optDouble(row, 0.0, "tempMin")))
                        .put("tempMaxC", round1(ToolSearchFetchCodec.optDouble(row, 0.0, "tempMax")))
                        .put("precipProb", ToolSearchFetchCodec.optInt(row, 0, "pop"))
                        .put("uvIndexMax", round1(ToolSearchFetchCodec.optDouble(row, 0.0, "uvIndex")))
                        .put("weatherCode", code)
                        .put("condition", row.optString("textDay", mapped.condition))
                        .put("icon", mapped.icon));
            }
        }

        return buildWidget("qweather", loc, current, hourly24, daily, elapsedMs, usedDeviceLocation, null);
    }

    static ConditionIcon mapWmoCode(int code, boolean isDay) {
        return switch (code) {
            case 0 -> new ConditionIcon("晴", isDay ? "clear-day" : "clear-night");
            case 1, 2 -> new ConditionIcon("多云", isDay ? "partly-cloudy" : "partly-cloudy-night");
            case 3 -> new ConditionIcon("阴", "cloudy");
            case 45, 48 -> new ConditionIcon("雾", "fog");
            case 51, 53, 55, 56, 57 -> new ConditionIcon("毛毛雨", "drizzle");
            case 61, 63, 65, 66, 67, 80, 81, 82 -> new ConditionIcon("雨", "rain");
            case 71, 73, 75, 77, 85, 86 -> new ConditionIcon("雪", "snow");
            case 95, 96, 99 -> new ConditionIcon("雷阵雨", "thunderstorm");
            default -> new ConditionIcon("多云", "cloudy");
        };
    }

    static ConditionIcon mapQWeatherIcon(int code) {
        if (code == 100) {
            return new ConditionIcon("晴", "clear-day");
        }
        if (code == 150) {
            return new ConditionIcon("晴", "clear-night");
        }
        if (code >= 101 && code <= 103) {
            return new ConditionIcon("多云", "partly-cloudy");
        }
        if (code >= 151 && code <= 153) {
            return new ConditionIcon("多云", "partly-cloudy-night");
        }
        if (code == 104) {
            return new ConditionIcon("阴", "cloudy");
        }
        if (code >= 300 && code <= 304) {
            return new ConditionIcon("雷阵雨", "thunderstorm");
        }
        if (code >= 305 && code <= 399) {
            return new ConditionIcon("雨", "rain");
        }
        if (code >= 400 && code <= 499) {
            return new ConditionIcon("雪", "snow");
        }
        if (code >= 500 && code <= 515) {
            return new ConditionIcon("雾霾", "fog");
        }
        return new ConditionIcon("多云", "cloudy");
    }

    private static JSONObject buildWidget(
            String provider,
            WeatherLocation loc,
            JSONObject current,
            JSONArray hourly24,
            JSONArray daily,
            long elapsedMs,
            boolean usedDeviceLocation,
            String fallbackFrom
    ) throws Exception {
        JSONObject locationObj = new JSONObject()
                .put("name", loc.name)
                .put("region", loc.region)
                .put("country", loc.country)
                .put("lat", round4(loc.lat))
                .put("lon", round4(loc.lon))
                .put("timezone", loc.timezone);
        JSONObject metaObj = new JSONObject()
                .put("elapsedMs", Math.max(0L, elapsedMs))
                .put("fallbackFrom", fallbackFrom == null ? JSONObject.NULL : fallbackFrom)
                .put("usedDeviceLocation", usedDeviceLocation);
        return new JSONObject()
                .put("ok", true)
                .put("schema", "qiban-widget/1")
                .put("kind", "weather")
                .put("provider", provider)
                .put("location", locationObj)
                .put("current", current)
                .put("hourly24", hourly24)
                .put("daily", daily)
                .put("meta", metaObj);
    }

    static double round1(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    static double round4(double value) {
        return Math.round(value * 10_000.0) / 10_000.0;
    }
}
