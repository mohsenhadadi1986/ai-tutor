package com.aitutor.tts;

/** Frontend uses the Web Speech API. No server audio. */
public final class BrowserTtsProvider implements TtsProvider {

    @Override
    public String id() {
        return "browser";
    }

    @Override
    public boolean available() {
        return false;
    }

    @Override
    public TtsAudio speak(String text) {
        throw new IllegalStateException("Browser TTS has no server audio.");
    }
}
