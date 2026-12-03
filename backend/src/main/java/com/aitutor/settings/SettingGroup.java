package com.aitutor.settings;

import java.util.List;

/** Admin-page sections for third-party service settings. */
public enum SettingGroup {
    LLM("llm", "LLM", "OpenAI-compatible chat completions. An empty API key uses the mock lesson.", List.of("llm")),
    VOICE(
            "voice",
            "Voice",
            "Server TTS when a key is set; otherwise the browser Web Speech API. Mic input uses the browser Speech Recognition API unless a server STT key is stored.",
            List.of("tts", "stt")),
    OTHER("other", "Other", "Other third-party services. None are configured yet.", List.of());

    private final String id;
    private final String label;
    private final String help;
    private final List<String> tests;

    SettingGroup(String id, String label, String help, List<String> tests) {
        this.id = id;
        this.label = label;
        this.help = help;
        this.tests = List.copyOf(tests);
    }

    public String id() {
        return id;
    }

    public String label() {
        return label;
    }

    public String help() {
        return help;
    }

    public List<String> tests() {
        return tests;
    }
}
