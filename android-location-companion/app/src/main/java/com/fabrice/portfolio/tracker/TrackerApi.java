package com.fabrice.portfolio.tracker;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

final class TrackerApi {
    static final class ApiException extends IOException {
        final int statusCode;
        ApiException(int statusCode, String message) { super(message); this.statusCode = statusCode; }
    }
    private TrackerApi() {}

    static JSONObject post(String baseUrl, String path, String token, JSONObject payload) throws Exception {
        String normalized = TrackerStore.normalizeBaseUrl(baseUrl);
        HttpURLConnection connection = (HttpURLConnection) new URL(normalized + path).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(15000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        if (token != null && !token.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + token);
        byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(body.length);
        try (OutputStream output = connection.getOutputStream()) { output.write(body); }
        int status = connection.getResponseCode();
        InputStream stream = status >= 200 && status < 300 ? connection.getInputStream() : connection.getErrorStream();
        String responseText = stream == null ? "" : readAll(stream);
        connection.disconnect();
        JSONObject result;
        try { result = responseText.isEmpty() ? new JSONObject() : new JSONObject(responseText); }
        catch (Exception ignored) { result = new JSONObject(); }
        if (status < 200 || status >= 300) {
            throw new ApiException(status, result.optString("error", "The portfolio location service returned HTTP " + status + "."));
        }
        return result;
    }

    private static String readAll(InputStream input) throws IOException {
        try (InputStream stream = input; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = stream.read(buffer)) != -1) output.write(buffer, 0, count);
            return output.toString("UTF-8");
        }
    }
}
