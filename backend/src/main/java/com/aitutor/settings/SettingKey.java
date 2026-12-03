package com.aitutor.settings;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** External-service settings that may be stored in Postgres (DB overrides env). */
public enum SettingKey {
    LLM_API_KEY(
            "LLM_API_KEY",
            SettingGroup.LLM,
            true,
            "API key",
            "OpenAI-compatible Bearer token. Never returned to the browser."),
    LLM_BASE_URL(
            "LLM_BASE_URL",
            SettingGroup.LLM,
            false,
            "Base URL",
            "OpenAI-compatible root, including /v1. Example: https://api.openai.com/v1"),
    LLM_MODEL("LLM_MODEL", SettingGroup.LLM, false, "Model", "Model id for that endpoint."),
    LLM_PROVIDER(
            "LLM_PROVIDER",
            SettingGroup.LLM,
            false,
            "Provider",
            "auto uses the mock lesson when there is no key. mock always uses the sample lesson.",
            List.of("auto", "mock")),
    TTS_API_KEY(
            "TTS_API_KEY",
            SettingGroup.VOICE,
            true,
            "TTS API key",
            "OpenAI-compatible speech key. Empty uses the browser Web Speech API."),
    TTS_BASE_URL(
            "TTS_BASE_URL",
            SettingGroup.VOICE,
            false,
            "TTS base URL",
            "OpenAI-compatible root, including /v1. The backend POSTs {base}/audio/speech."),
    TTS_MODEL("TTS_MODEL", SettingGroup.VOICE, false, "TTS model", "Speech model id."),
    TTS_VOICE("TTS_VOICE", SettingGroup.VOICE, false, "TTS voice", "Voice id for that endpoint."),
    TTS_PROVIDER(
            "TTS_PROVIDER",
            SettingGroup.VOICE,
            false,
            "TTS provider",
            "auto uses server TTS when there is a key. browser or none forces the Web Speech API.",
            List.of("auto", "browser", "none")),
    STT_API_KEY(
            "STT_API_KEY",
            SettingGroup.VOICE,
            true,
            "STT API key",
            "Optional OpenAI-compatible transcription key. The classroom mic still uses the browser unless a future server STT path is enabled."),
    STT_BASE_URL(
            "STT_BASE_URL",
            SettingGroup.VOICE,
            false,
            "STT base URL",
            "OpenAI-compatible root, including /v1."),
    STT_MODEL("STT_MODEL", SettingGroup.VOICE, false, "STT model", "Transcription model id."),
    STT_PROVIDER(
            "STT_PROVIDER",
            SettingGroup.VOICE,
            false,
            "STT provider",
            "auto uses the browser mic today. Stored for the same override rules as TTS.",
            List.of("auto", "browser"));

    private final String id;
    private final SettingGroup group;
    private final boolean secret;
    private final String label;
    private final String help;
    private final List<String> options;

    SettingKey(String id, SettingGroup group, boolean secret, String label, String help) {
        this(id, group, secret, label, help, List.of());
    }

    SettingKey(String id, SettingGroup group, boolean secret, String label, String help, List<String> options) {
        this.id = id;
        this.group = group;
        this.secret = secret;
        this.label = label;
        this.help = help;
        this.options = List.copyOf(options);
    }

    public String id() {
        return id;
    }

    public SettingGroup group() {
        return group;
    }

    public boolean secret() {
        return secret;
    }

    public String label() {
        return label;
    }

    public String help() {
        return help;
    }

    public List<String> options() {
        return options;
    }

    public boolean url() {
        return id.endsWith("_BASE_URL");
    }

    public static Optional<SettingKey> find(String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        String wanted = id.trim();
        return Arrays.stream(values()).filter(key -> key.id.equals(wanted)).findFirst();
    }

    public String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String value = raw.trim();
        if (!options.isEmpty()) {
            return value.toLowerCase(Locale.ROOT);
        }
        if (url() && value.endsWith("/")) {
            return value.substring(0, value.length() - 1);
        }
        return value;
    }
}
