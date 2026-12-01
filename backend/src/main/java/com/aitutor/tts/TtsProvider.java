package com.aitutor.tts;

public interface TtsProvider {

    String id();

    boolean available();

    TtsAudio speak(String text) throws Exception;
}
