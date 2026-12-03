package com.aitutor.settings;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import com.aitutor.llm.LlmProperties;
import com.aitutor.tts.TtsProperties;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * In-memory snapshot of DB setting overrides. Reloaded on startup and on save — never
 * queried from the lesson WebSocket path.
 */
@Service
public class RuntimeSettings {

    private static final Logger log = LoggerFactory.getLogger(RuntimeSettings.class);

    private final AppSettingRepository repository;
    private final SettingsCryptoProperties crypto;
    private final LlmProperties envLlm;
    private final TtsProperties envTts;
    private final SttProperties envStt;
    private final AtomicReference<Map<String, String>> stored = new AtomicReference<>(Map.of());

    public RuntimeSettings(
            AppSettingRepository repository,
            SettingsCryptoProperties crypto,
            LlmProperties envLlm,
            TtsProperties envTts,
            SttProperties envStt) {
        this.repository = repository;
        this.crypto = crypto;
        this.envLlm = envLlm;
        this.envTts = envTts;
        this.envStt = envStt;
    }

    @PostConstruct
    void init() {
        reloadQuietly();
    }

    public LlmProperties llm() {
        return SettingsResolver.llm(envLlm, stored.get());
    }

    public TtsProperties tts() {
        return SettingsResolver.tts(envTts, stored.get());
    }

    public SttProperties stt() {
        return SettingsResolver.stt(envStt, stored.get());
    }

    public LlmProperties envLlm() {
        return envLlm;
    }

    public TtsProperties envTts() {
        return envTts;
    }

    public SttProperties envStt() {
        return envStt;
    }

    public Map<String, String> db() {
        return stored.get();
    }

    public void reloadQuietly() {
        try {
            reload();
        } catch (RuntimeException ex) {
            log.warn("Could not load settings from the database; using environment values");
            stored.set(Map.of());
        }
    }

    public synchronized void reload() {
        Map<String, String> next = new LinkedHashMap<>();
        byte[] key = crypto.keyBytes();
        for (AppSettingEntity row : repository.findAll()) {
            SettingKey setting = SettingKey.find(row.getKey()).orElse(null);
            if (setting == null) {
                continue;
            }
            String value;
            if (setting.secret()) {
                if (key == null || row.getCiphertext() == null || row.getCiphertext().isBlank()) {
                    continue;
                }
                try {
                    value = SettingsCrypto.decrypt(row.getCiphertext(), key);
                } catch (RuntimeException ex) {
                    log.warn("Could not decrypt setting {}", setting.id());
                    continue;
                }
            } else {
                value = row.getPlaintext();
            }
            if (value != null && !value.isBlank()) {
                next.put(setting.id(), value);
            }
        }
        stored.set(Map.copyOf(next));
    }
}
