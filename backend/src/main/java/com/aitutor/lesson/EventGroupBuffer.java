package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;

/**
 * Holds a parallel group until it is complete, then runs {@link BoardFormulaSync} so a formula spoken
 * in {@code say} can be written on the board in the same beat.
 */
public final class EventGroupBuffer {

    private final BoardFormulaSync sync = new BoardFormulaSync();
    private final List<TutorEvent> pending = new ArrayList<>();

    public List<TutorEvent> accept(Iterable<TutorEvent> incoming) {
        if (incoming == null) {
            return List.of();
        }
        List<TutorEvent> out = new ArrayList<>();
        for (TutorEvent event : incoming) {
            if (event == null) {
                continue;
            }
            if ("ask_user".equals(event.type())) {
                out.addAll(flush());
                pending.add(event);
                out.addAll(flush());
                continue;
            }
            if (Boolean.TRUE.equals(event.parallelWithPrev()) && !pending.isEmpty()) {
                pending.add(event);
            } else {
                out.addAll(flush());
                pending.add(event);
            }
        }
        return List.copyOf(out);
    }

    public List<TutorEvent> finish() {
        return flush();
    }

    private List<TutorEvent> flush() {
        if (pending.isEmpty()) {
            return List.of();
        }
        List<TutorEvent> group = List.copyOf(pending);
        pending.clear();
        return sync.apply(group);
    }
}
