package com.aitutor.settings;

import com.aitutor.settings.SettingsDtos.ConnectionTestRequest;
import com.aitutor.settings.SettingsDtos.ConnectionTestResult;
import com.aitutor.settings.SettingsDtos.SettingsPutRequest;
import com.aitutor.settings.SettingsDtos.SettingsSnapshot;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/settings")
public class SettingsController {

    private final SettingsService settings;

    public SettingsController(SettingsService settings) {
        this.settings = settings;
    }

    @GetMapping
    public SettingsSnapshot get() {
        return settings.snapshot();
    }

    @PutMapping
    public SettingsSnapshot put(@RequestBody(required = false) SettingsPutRequest request) {
        return settings.save(request);
    }

    @PostMapping("/test")
    public ConnectionTestResult test(@RequestBody(required = false) ConnectionTestRequest request) {
        String service = request == null ? "" : request.service();
        return settings.test(service, request == null ? null : request.values());
    }
}
