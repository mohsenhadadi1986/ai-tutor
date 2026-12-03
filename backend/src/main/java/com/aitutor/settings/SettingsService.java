package com.aitutor.settings;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.aitutor.settings.SettingsDtos.ConnectionTestResult;
import com.aitutor.settings.SettingsDtos.SettingFieldView;
import com.aitutor.settings.SettingsDtos.SettingGroupView;
import com.aitutor.settings.SettingsDtos.SettingsPutRequest;
import com.aitutor.settings.SettingsDtos.SettingsSnapshot;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SettingsService {

    private static final Logger log = LoggerFactory.getLogger(SettingsService.class);
    private static final int SECRET_MAX = 8192;
    private static final int PLAIN_MAX = 2048;
    static final String ENCRYPTION_MISSING =
            "Cannot save secret values because SETTINGS_ENCRYPTION_KEY is not set. Generate one with: openssl rand -base64 32";

    private final AppSettingRepository repository;
    private final SettingsCryptoProperties crypto;
    private final RuntimeSettings runtime;
    private final ConnectionTester tester;

    public SettingsService(
            AppSettingRepository repository,
            SettingsCryptoProperties crypto,
            RuntimeSettings runtime,
            ConnectionTester tester) {
        this.repository = repository;
        this.crypto = crypto;
        this.runtime = runtime;
        this.tester = tester;
    }

    public SettingsSnapshot snapshot() {
        List<SettingGroupView> groups = new ArrayList<>();
        Map<String, String> db = runtime.db();
        for (SettingGroup group : SettingGroup.values()) {
            List<SettingFieldView> fields = new ArrayList<>();
            for (SettingKey key : SettingKey.values()) {
                if (key.group() != group) {
                    continue;
                }
                fields.add(field(key, db));
            }
            groups.add(new SettingGroupView(group.id(), group.label(), group.help(), group.tests(), fields));
        }
        boolean ready = crypto.ready();
        return new SettingsSnapshot(ready, ready ? "" : ENCRYPTION_MISSING, groups);
    }

    @Transactional
    public SettingsSnapshot save(SettingsPutRequest request) {
        Map<String, String> values = request == null || request.values() == null ? Map.of() : request.values();
        List<String> clear = request == null || request.clear() == null ? List.of() : request.clear();
        for (String id : clear) {
            requireKey(id);
        }
        boolean savingSecret = false;
        for (Map.Entry<String, String> entry : values.entrySet()) {
            SettingKey key = requireKey(entry.getKey());
            if (key.secret() && entry.getValue() != null && !entry.getValue().isBlank()) {
                savingSecret = true;
            }
        }
        if (savingSecret && !crypto.ready()) {
            throw new SettingsException(400, ENCRYPTION_MISSING);
        }
        synchronized (runtime) {
            for (String id : clear) {
                SettingKey key = requireKey(id);
                repository.deleteById(key.id());
                log.info("cleared setting {}", key.id());
            }
            for (Map.Entry<String, String> entry : values.entrySet()) {
                SettingKey key = requireKey(entry.getKey());
                if (clear.contains(key.id())) {
                    continue;
                }
                String raw = entry.getValue();
                if (key.secret() && (raw == null || raw.isBlank())) {
                    continue;
                }
                if (raw == null || raw.isBlank()) {
                    repository.deleteById(key.id());
                    log.info("cleared setting {}", key.id());
                    continue;
                }
                String value = key.normalize(raw);
                validate(key, value);
                AppSettingEntity row =
                        repository.findById(key.id()).orElseGet(() -> new AppSettingEntity(key.id(), key.secret()));
                row.setSecret(key.secret());
                row.setUpdatedAt(Instant.now());
                if (key.secret()) {
                    row.setCiphertext(SettingsCrypto.encrypt(value, crypto.keyBytes()));
                    row.setPlaintext(null);
                } else {
                    row.setPlaintext(value);
                    row.setCiphertext(null);
                }
                repository.save(row);
                log.info("updated setting {}", key.id());
            }
            runtime.reload();
        }
        return snapshot();
    }

    public ConnectionTestResult test(String service, Map<String, String> overrides) {
        Map<String, String> merged = mergeForTest(overrides);
        String id = service == null ? "" : service.trim().toLowerCase(Locale.ROOT);
        return switch (id) {
            case "llm" -> tester.testLlm(SettingsResolver.llm(runtime.envLlm(), merged));
            case "tts" -> tester.testTts(SettingsResolver.tts(runtime.envTts(), merged));
            case "stt" -> tester.testStt(SettingsResolver.stt(runtime.envStt(), merged));
            default -> throw new SettingsException(400, "Unknown service. Use llm, tts, or stt.");
        };
    }

    private Map<String, String> mergeForTest(Map<String, String> overrides) {
        Map<String, String> merged = new HashMap<>(runtime.db());
        if (overrides == null) {
            return merged;
        }
        for (Map.Entry<String, String> entry : overrides.entrySet()) {
            SettingKey key = requireKey(entry.getKey());
            String raw = entry.getValue();
            if (raw == null || raw.isBlank()) {
                continue;
            }
            String value = key.normalize(raw);
            validate(key, value);
            merged.put(key.id(), value);
        }
        return merged;
    }

    private SettingFieldView field(SettingKey key, Map<String, String> db) {
        String env = envValue(key);
        String source = SettingsResolver.source(db, key, env);
        String effective = SettingsResolver.first(db, key, env);
        boolean set = effective != null && !effective.isBlank();
        if (key.secret()) {
            return new SettingFieldView(
                    key.id(),
                    key.label(),
                    key.help(),
                    true,
                    set,
                    source,
                    null,
                    set ? SecretMasker.mask(effective) : "",
                    key.options());
        }
        return new SettingFieldView(
                key.id(),
                key.label(),
                key.help(),
                false,
                set,
                source,
                set ? effective : "",
                null,
                key.options());
    }

    private String envValue(SettingKey key) {
        return switch (key) {
            case LLM_API_KEY -> runtime.envLlm().apiKey();
            case LLM_BASE_URL -> runtime.envLlm().baseUrl();
            case LLM_MODEL -> runtime.envLlm().model();
            case LLM_PROVIDER -> runtime.envLlm().provider();
            case TTS_API_KEY -> runtime.envTts().apiKey();
            case TTS_BASE_URL -> runtime.envTts().baseUrl();
            case TTS_MODEL -> runtime.envTts().model();
            case TTS_VOICE -> runtime.envTts().voice();
            case TTS_PROVIDER -> runtime.envTts().provider();
            case STT_API_KEY -> runtime.envStt().apiKey();
            case STT_BASE_URL -> runtime.envStt().baseUrl();
            case STT_MODEL -> runtime.envStt().model();
            case STT_PROVIDER -> runtime.envStt().provider();
        };
    }

    private static SettingKey requireKey(String id) {
        return SettingKey.find(id)
                .orElseThrow(() -> new SettingsException(400, "Unknown setting" + (id == null ? "" : "")));
    }

    static void validate(SettingKey key, String value) {
        int max = key.secret() ? SECRET_MAX : PLAIN_MAX;
        if (value.length() > max) {
            throw new SettingsException(400, key.id() + " is too long");
        }
        if (!key.options().isEmpty() && !key.options().contains(value)) {
            throw new SettingsException(400, key.id() + " must be one of: " + String.join(", ", key.options()));
        }
        if (key.url()) {
            try {
                URI uri = URI.create(value);
                String scheme = uri.getScheme();
                if (scheme == null
                        || (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme))
                        || uri.getHost() == null
                        || uri.getHost().isBlank()) {
                    throw new SettingsException(400, key.id() + " must be an http(s) URL");
                }
            } catch (IllegalArgumentException ex) {
                throw new SettingsException(400, key.id() + " must be an http(s) URL");
            }
        }
    }

}
