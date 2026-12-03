package com.aitutor.settings;

import java.util.Map;

import com.aitutor.llm.LlmProperties;
import com.aitutor.tts.TtsProperties;

/** DB value wins when present; env (including Spring defaults) is the fallback. */
public final class SettingsResolver {

    private SettingsResolver() {}

    public static LlmProperties llm(LlmProperties env, Map<String, String> db) {
        LlmProperties fallback = env == null ? new LlmProperties("", "", "", "auto") : env;
        return new LlmProperties(
                first(db, SettingKey.LLM_API_KEY, fallback.apiKey()),
                first(db, SettingKey.LLM_BASE_URL, fallback.baseUrl()),
                first(db, SettingKey.LLM_MODEL, fallback.model()),
                first(db, SettingKey.LLM_PROVIDER, fallback.provider()));
    }

    public static TtsProperties tts(TtsProperties env, Map<String, String> db) {
        TtsProperties fallback = env == null ? new TtsProperties("", "", "", "", "auto") : env;
        return new TtsProperties(
                first(db, SettingKey.TTS_API_KEY, fallback.apiKey()),
                first(db, SettingKey.TTS_BASE_URL, fallback.baseUrl()),
                first(db, SettingKey.TTS_MODEL, fallback.model()),
                first(db, SettingKey.TTS_VOICE, fallback.voice()),
                first(db, SettingKey.TTS_PROVIDER, fallback.provider()));
    }

    public static SttProperties stt(SttProperties env, Map<String, String> db) {
        SttProperties fallback = env == null ? new SttProperties("", "", "", "auto") : env;
        return new SttProperties(
                first(db, SettingKey.STT_API_KEY, fallback.apiKey()),
                first(db, SettingKey.STT_BASE_URL, fallback.baseUrl()),
                first(db, SettingKey.STT_MODEL, fallback.model()),
                first(db, SettingKey.STT_PROVIDER, fallback.provider()));
    }

    public static String first(Map<String, String> db, SettingKey key, String envValue) {
        if (db != null) {
            String stored = db.get(key.id());
            if (stored != null && !stored.isBlank()) {
                return stored;
            }
        }
        return envValue;
    }

    public static String source(Map<String, String> db, SettingKey key, String envValue) {
        if (db != null) {
            String stored = db.get(key.id());
            if (stored != null && !stored.isBlank()) {
                return "database";
            }
        }
        if (envValue != null && !envValue.isBlank()) {
            return "environment";
        }
        return "unset";
    }
}
