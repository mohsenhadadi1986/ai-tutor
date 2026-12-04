package com.aitutor.settings;

import java.util.List;
import java.util.Map;

public final class SettingsDtos {
    private SettingsDtos() {}

    public record SettingFieldView(
            String key,
            String label,
            String help,
            boolean secret,
            boolean set,
            String source,
            String value,
            String maskedValue,
            List<String> options) {}

    public record SettingGroupView(String id, String label, String help, List<String> tests, List<SettingFieldView> fields) {}

    public record SettingsSnapshot(boolean encryptionReady, String encryptionMessage, List<SettingGroupView> groups) {}

    public record SettingsPutRequest(Map<String, String> values, List<String> clear) {}

    public record ConnectionTestRequest(String service, Map<String, String> values) {}

    public record ConnectionTestResult(boolean ok, String service, String message, String code, Long latencyMs) {
        public ConnectionTestResult(boolean ok, String service, String message) {
            this(ok, service, message, null, null);
        }
    }
}
