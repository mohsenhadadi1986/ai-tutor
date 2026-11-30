package com.aitutor.lesson;

import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

@Component
public class SessionStore {
    private final ConcurrentHashMap<String, SessionState> sessions = new ConcurrentHashMap<>();

    public SessionState put(SessionState state) {
        return sessions.put(state.id(), state);
    }

    public SessionState get(String id) {
        return sessions.get(id);
    }

    public SessionState remove(String id) {
        SessionState state = sessions.remove(id);
        if (state != null) {
            state.cancel().cancel();
        }
        return state;
    }
}
