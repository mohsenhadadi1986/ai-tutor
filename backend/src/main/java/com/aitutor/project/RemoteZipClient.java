package com.aitutor.project;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Fetches a remote zip with a hard size cap. Does not log the body. */
public interface RemoteZipClient {
    byte[] fetch(URI uri, int maxBytes) throws IOException, InterruptedException;

    static RemoteZipClient http() {
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(15))
                .build();
        return (uri, maxBytes) -> {
            HttpRequest request = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(30))
                    .header("User-Agent", "ai-tutor")
                    .header("Accept", "application/zip")
                    .GET()
                    .build();
            HttpResponse<InputStream> response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream body = response.body()) {
                if (response.statusCode() < 200 || response.statusCode() >= 300) {
                    throw new ProjectImportException("Could not download that GitHub repository.");
                }
                byte[] data = body.readNBytes(maxBytes + 1);
                if (data.length > maxBytes) {
                    throw new ProjectImportException("Zip is too large.");
                }
                return data;
            }
        };
    }
}
