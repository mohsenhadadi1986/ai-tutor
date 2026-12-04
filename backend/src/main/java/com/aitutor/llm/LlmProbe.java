package com.aitutor.llm;

/** Tiny lesson used by Test LLM. Parsed with the same EventStreamParser as a real lesson. */
public final class LlmProbe {

    public static final String SYSTEM =
            """
            You output TutorEvent JSON only. No markdown, no commentary, no code fences.
            Each event must match the tutor contract (id, type, and the fields for that type).
            """;

    public static final String USER =
            """
            Reply with exactly this JSON array and nothing else:
            [{"id":"t1","type":"say","text":"ok"},{"id":"t2","type":"board_write","mode":"text","content":"Energy scale"}]
            """;

    private LlmProbe() {}
}
