package com.qiban.companion;

import java.io.IOException;
import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.function.Supplier;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) official structured weather data proxy outputting
 * {@code qiban-widget/1} ({@code kind: "weather"}). Defaults to keyless Open-Meteo,
 * seamlessly upgrades to QWeather when configured in Vault-protected {@code fritia_tool_config},
 * and automatically falls back to Open-Meteo on QWeather error.
 */
final class ToolWeatherService {
    static final class Coordinates {
        final double lat;
        final double lon;

        Coordinates(double lat, double lon) {
            this.lat = lat;
            this.lon = lon;
        }
    }

    private final ToolHttpTransport transport;
    private final ExecutorService executor;
    private final Supplier<ToolWeatherNormalization.QWeatherConfig> configSupplier;
    private final Supplier<Coordinates> deviceLocationSupplier;

    ToolWeatherService(
            ToolHttpTransport transport,
            ExecutorService executor,
            Supplier<ToolWeatherNormalization.QWeatherConfig> configSupplier,
            Supplier<Coordinates> deviceLocationSupplier
    ) {
        this.transport = transport;
        this.executor = executor;
        this.configSupplier = configSupplier != null ? configSupplier : () -> null;
        this.deviceLocationSupplier = deviceLocationSupplier != null ? deviceLocationSupplier : () -> null;
    }

    ToolSearchFetchModels.ApiResult handleWeather(JSONObject obj) {
        long startMs = System.currentTimeMillis();
        String city = obj.optString("city", "").trim();
        Double lat = optNullableDouble(obj, "lat");
        Double lon = optNullableDouble(obj, "lon");
        int days = Math.max(1, Math.min(14, ToolSearchFetchCodec.optInt(obj, 7, "days")));
        boolean useDeviceLoc = obj.optBoolean("useDeviceLocation", false);
        String lang = obj.optString("lang", "zh").trim();
        if (lang.isEmpty()) {
            lang = "zh";
        }

        boolean usedDeviceLocation = false;
        if ((lat == null || lon == null) && useDeviceLoc) {
            Coordinates coord = deviceLocationSupplier.get();
            if (coord != null && Double.isFinite(coord.lat) && Double.isFinite(coord.lon)) {
                lat = coord.lat;
                lon = coord.lon;
                usedDeviceLocation = true;
            }
        }
        if (lat != null && lon != null) {
            if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
                return error(400, "invalid lat/lon coordinates");
            }
        } else if (city.isEmpty()) {
            String msg = useDeviceLoc
                    ? "未获得设备定位授权或定位不可用，请提供具体城市名称（如「上海」「威海荣成」）。"
                    : "missing city or lat/lon";
            return error(400, msg);
        }

        String fallbackFrom = null;
        ToolWeatherNormalization.QWeatherConfig qw = configSupplier.get();
        if (qw != null) {
            try {
                JSONObject qwResult = fetchQWeather(qw, city, lat, lon, days, lang, startMs, usedDeviceLocation);
                return new ToolSearchFetchModels.ApiResult(200, qwResult);
            } catch (Exception ignored) {
                fallbackFrom = "qweather";
            }
        }

        try {
            JSONObject omResult = fetchOpenMeteo(city, lat, lon, days, lang, startMs, usedDeviceLocation, fallbackFrom);
            return new ToolSearchFetchModels.ApiResult(200, omResult);
        } catch (Exception e) {
            return error(502, e.getMessage() == null ? "weather upstream failed" : e.getMessage());
        }
    }

    private JSONObject fetchOpenMeteo(
            String city,
            Double lat,
            Double lon,
            int days,
            String lang,
            long startMs,
            boolean usedDeviceLocation,
            String fallbackFrom
    ) throws Exception {
        ToolWeatherNormalization.WeatherLocation loc;
        if (lat != null && lon != null) {
            String label = city.isEmpty() ? String.format(Locale.US, "%.2f, %.2f", lat, lon) : city;
            loc = new ToolWeatherNormalization.WeatherLocation(label, "", "", lat, lon, "auto", null);
        } else {
            loc = geocodeOpenMeteo(city, lang);
        }

        String url = "https://api.open-meteo.com/v1/forecast"
                + "?latitude=" + formatCoord(loc.lat)
                + "&longitude=" + formatCoord(loc.lon)
                + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day"
                + "&hourly=temperature_2m,precipitation_probability,weather_code"
                + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max"
                + "&forecast_days=" + days
                + "&timezone=auto";
        byte[] data = getRawBytes(url, Map.of());
        return ToolWeatherNormalization.normalizeOpenMeteo(
                data,
                loc,
                days,
                System.currentTimeMillis() - startMs,
                usedDeviceLocation,
                fallbackFrom
        );
    }

    private ToolWeatherNormalization.WeatherLocation geocodeOpenMeteo(String city, String lang) throws Exception {
        java.util.List<ToolSearchFetchHelpers.GeoCandidate> candidates =
                ToolSearchFetchHelpers.buildGeocodeCandidates(city);
        for (ToolSearchFetchHelpers.GeoCandidate cand : candidates) {
            String url = "https://geocoding-api.open-meteo.com/v1/search"
                    + "?name=" + urlEncode(cand.query)
                    + "&count=1&language=" + urlEncode(lang)
                    + "&format=json";
            try {
                byte[] data = getRawBytes(url, Map.of());
                JSONObject json = new JSONObject(new String(data, StandardCharsets.UTF_8));
                JSONArray results = json.optJSONArray("results");
                if (results == null || results.length() == 0) {
                    continue;
                }
                JSONObject first = results.getJSONObject(0);
                String matched = first.optString("name", cand.query);
                String displayName = cand.prefectureFallback ? (matched + "（原查：" + city + "）") : matched;
                return new ToolWeatherNormalization.WeatherLocation(
                        displayName,
                        first.optString("admin1", ""),
                        first.optString("country", ""),
                        first.getDouble("latitude"),
                        first.getDouble("longitude"),
                        first.optString("timezone", "auto"),
                        null
                );
            } catch (Exception ignored) {
            }
        }
        throw new IOException("未找到城市：" + city);
    }

    private JSONObject fetchQWeather(
            ToolWeatherNormalization.QWeatherConfig config,
            String city,
            Double lat,
            Double lon,
            int days,
            String lang,
            long startMs,
            boolean usedDeviceLocation
    ) throws Exception {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("X-QW-Api-Key", config.apiKey);
        ToolWeatherNormalization.WeatherLocation loc;
        if (lat != null && lon != null) {
            String coordParam = formatCoord(lon) + "," + formatCoord(lat);
            String label = city.isEmpty() ? String.format(Locale.US, "%.2f, %.2f", lat, lon) : city;
            loc = new ToolWeatherNormalization.WeatherLocation(label, "", "", lat, lon, "auto", coordParam);
        } else {
            String geoUrl = config.baseUrl + "/geo/v2/city/lookup?location=" + urlEncode(city)
                    + "&number=1&lang=" + urlEncode(lang);
            byte[] geoBytes = getRawBytes(geoUrl, headers);
            JSONObject geo = new JSONObject(new String(geoBytes, StandardCharsets.UTF_8));
            JSONArray list = geo.optJSONArray("location");
            if (!"200".equals(geo.optString("code", "")) || list == null || list.length() == 0) {
                throw new IOException("QWeather city lookup failed");
            }
            JSONObject first = list.getJSONObject(0);
            double la = ToolSearchFetchCodec.optDouble(first, Double.NaN, "lat");
            double lo = ToolSearchFetchCodec.optDouble(first, Double.NaN, "lon");
            if (!Double.isFinite(la) || !Double.isFinite(lo)) {
                throw new IOException("QWeather city coordinates missing");
            }
            String locId = first.optString("id", formatCoord(lo) + "," + formatCoord(la));
            loc = new ToolWeatherNormalization.WeatherLocation(
                    first.optString("name", city),
                    first.optString("adm1", ""),
                    first.optString("country", ""),
                    la,
                    lo,
                    first.optString("tz", "auto"),
                    locId
            );
        }

        String locParam = loc.locationId != null ? loc.locationId : (formatCoord(loc.lon) + "," + formatCoord(loc.lat));
        String dailyPath = days <= 3 ? "3d" : "7d";
        String nowUrl = config.baseUrl + "/v7/weather/now?location=" + urlEncode(locParam) + "&lang=" + urlEncode(lang);
        String hourlyUrl = config.baseUrl + "/v7/weather/24h?location=" + urlEncode(locParam) + "&lang=" + urlEncode(lang);
        String dailyUrl = config.baseUrl + "/v7/weather/" + dailyPath + "?location=" + urlEncode(locParam) + "&lang=" + urlEncode(lang);

        Future<byte[]> nowF = executor.submit(() -> getRawBytes(nowUrl, headers));
        Future<byte[]> hourlyF = executor.submit(() -> getRawBytes(hourlyUrl, headers));
        Future<byte[]> dailyF = executor.submit(() -> getRawBytes(dailyUrl, headers));
        return ToolWeatherNormalization.normalizeQWeather(
                nowF.get(),
                hourlyF.get(),
                dailyF.get(),
                loc,
                days,
                System.currentTimeMillis() - startMs,
                usedDeviceLocation
        );
    }

    private byte[] getRawBytes(String url, Map<String, String> extraHeaders) throws IOException {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Accept", "application/json");
        headers.putAll(extraHeaders);
        ToolHttpTransport.HttpResponse resp = transport.send("GET", url, headers, null, 1_048_576);
        if (resp.statusCode < 200 || resp.statusCode >= 300) {
            throw new IOException("weather HTTP " + resp.statusCode);
        }
        return resp.body;
    }

    private static Double optNullableDouble(JSONObject obj, String key) {
        if (!obj.has(key) || obj.isNull(key)) {
            return null;
        }
        double val = ToolSearchFetchCodec.optDouble(obj, Double.NaN, key);
        return Double.isFinite(val) ? val : null;
    }

    private static String formatCoord(double v) {
        return String.format(Locale.US, "%.4f", v);
    }

    private static String urlEncode(String raw) {
        String input = raw == null ? "" : raw;
        try {
            return URLEncoder.encode(input, "UTF-8");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException("UTF-8 encoding unavailable", e);
        }
    }

    private static ToolSearchFetchModels.ApiResult error(int status, String message) {
        try {
            return new ToolSearchFetchModels.ApiResult(status, new JSONObject()
                    .put("ok", false)
                    .put("error", message == null ? "weather error" : message));
        } catch (Exception ignored) {
            return new ToolSearchFetchModels.ApiResult(status, new JSONObject());
        }
    }
}
