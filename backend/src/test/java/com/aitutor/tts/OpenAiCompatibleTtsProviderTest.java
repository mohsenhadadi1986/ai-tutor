package com.aitutor.tts;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class OpenAiCompatibleTtsProviderTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void postsToAudioSpeechAndReturnsMpegBytes() throws Exception {
        HttpClient client = mock(HttpClient.class);
        @SuppressWarnings("unchecked")
        HttpResponse<byte[]> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new byte[] {1, 2, 3});
        when(response.headers())
                .thenReturn(HttpHeaders.of(Map.of("Content-Type", List.of("audio/mpeg")), (a, b) -> true));
        AtomicReference<HttpRequest> sent = new AtomicReference<>();
        when(client.send(any(HttpRequest.class), any())).thenAnswer(invocation -> {
            sent.set(invocation.getArgument(0));
            return response;
        });

        TtsProperties properties =
                new TtsProperties("sk-test", "https://api.openai.com/v1", "tts-1", "nova", "auto");
        OpenAiCompatibleTtsProvider provider = new OpenAiCompatibleTtsProvider(properties, mapper, client);
        TtsAudio audio = provider.speak("  Hello class  ");

        assertArrayEquals(new byte[] {1, 2, 3}, audio.bytes());
        assertEquals("audio/mpeg", audio.contentType());
        HttpRequest request = sent.get();
        assertEquals("https://api.openai.com/v1/audio/speech", request.uri().toString());
        assertEquals("Bearer sk-test", request.headers().firstValue("Authorization").orElse(""));
        JsonNode node = mapper.readTree(readBody(request));
        assertEquals("tts-1", node.path("model").asText());
        assertEquals("Hello class", node.path("input").asText());
        assertEquals("nova", node.path("voice").asText());
        assertEquals("mp3", node.path("response_format").asText());
    }

    @Test
    void non2xxBecomesIoExceptionWithoutDumpingTheKey() throws Exception {
        HttpClient client = mock(HttpClient.class);
        @SuppressWarnings("unchecked")
        HttpResponse<byte[]> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(401);
        when(response.body()).thenReturn("unauthorized".getBytes(StandardCharsets.UTF_8));
        when(response.headers()).thenReturn(HttpHeaders.of(Map.of(), (a, b) -> true));
        when(client.send(any(HttpRequest.class), any())).thenAnswer(invocation -> response);

        TtsProperties properties =
                new TtsProperties("sk-secret-key", "https://api.openai.com/v1", "tts-1", "nova", "auto");
        OpenAiCompatibleTtsProvider provider = new OpenAiCompatibleTtsProvider(properties, mapper, client);
        IOException ex = assertThrows(IOException.class, () -> provider.speak("Hello"));
        assertTrue(ex.getMessage().contains("401"));
        assertFalse(ex.getMessage().contains("sk-secret-key"));
    }

    private static String readBody(HttpRequest request) throws InterruptedException {
        CountDownLatch done = new CountDownLatch(1);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        request.bodyPublisher()
                .orElseThrow()
                .subscribe(new Flow.Subscriber<>() {
                    @Override
                    public void onSubscribe(Flow.Subscription subscription) {
                        subscription.request(Long.MAX_VALUE);
                    }

                    @Override
                    public void onNext(ByteBuffer item) {
                        byte[] bytes = new byte[item.remaining()];
                        item.get(bytes);
                        out.writeBytes(bytes);
                    }

                    @Override
                    public void onError(Throwable throwable) {
                        done.countDown();
                    }

                    @Override
                    public void onComplete() {
                        done.countDown();
                    }
                });
        assertTrue(done.await(2, TimeUnit.SECONDS));
        return out.toString(StandardCharsets.UTF_8);
    }
}
