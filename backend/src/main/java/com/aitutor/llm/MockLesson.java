package com.aitutor.llm;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;

/** Deterministic Java + Angular sample used when no LLM key is configured. */
public final class MockLesson {

    private MockLesson() {}

    public static List<TutorEvent> remaining(String topic, String lastEventId) {
        List<TutorEvent> all = projectLesson(topic);
        if (lastEventId == null || lastEventId.isBlank()) {
            return all;
        }
        for (int i = 0; i < all.size(); i++) {
            if (lastEventId.equals(all.get(i).id())) {
                return List.copyOf(all.subList(i + 1, all.size()));
            }
        }
        return all;
    }

    public static List<TutorEvent> answerQuestion(String topic, LessonSnapshot snapshot) {
        String question = snapshot == null || snapshot.question() == null ? "" : snapshot.question().strip();
        String at = snapshot == null || snapshot.lastEventId() == null || snapshot.lastEventId().isBlank()
                ? "the start"
                : snapshot.lastEventId();
        String board = question.length() <= 32 ? question : question.substring(0, 32);
        List<TutorEvent> events = new ArrayList<>();
        events.add(say(
                "q-ans",
                "You asked: "
                        + question
                        + ". We are at "
                        + at
                        + ". I will answer from the current files and board, then continue."));
        events.add(new TutorEvent(
                "q-board",
                "board_write",
                true,
                null,
                "text",
                "Q: " + board,
                null,
                null,
                null,
                null,
                null));
        events.addAll(remaining(topic, snapshot == null ? "" : snapshot.lastEventId()));
        return List.copyOf(events);
    }

    private static TutorEvent say(String id, String text) {
        return new TutorEvent(id, "say", null, text, null, null, null, null, null, null, null);
    }

    public static List<TutorEvent> projectLesson(String topic) {
        String asked = topic == null || topic.isBlank() ? "a small full-stack app" : topic.strip();
        String controller =
                """
                package com.example.demo;

                import org.springframework.web.bind.annotation.GetMapping;
                import org.springframework.web.bind.annotation.RequestMapping;
                import org.springframework.web.bind.annotation.RestController;

                @RestController
                @RequestMapping("/api/greetings")
                class GreetingController {
                    @GetMapping
                    Greeting hello() {
                        return new Greeting("Hello from Spring");
                    }
                }

                record Greeting(String message) {}
                """;
        String python =
                """
                def two_sum(nums, target):
                    seen = {}
                    for i, num in enumerate(nums):
                        need = target - num
                        if need in seen:
                            return [seen[need], i]
                        seen[num] = i
                    return []

                print(two_sum([2, 7, 11, 15], 9))
                """;
        String service =
                """
                import { HttpClient } from '@angular/common/http';
                import { Injectable } from '@angular/core';

                @Injectable({ providedIn: 'root' })
                export class GreetingService {
                  constructor(private readonly http: HttpClient) {}

                  load() {
                    return this.http.get<{ message: string }>('/api/greetings');
                  }
                }
                """;
        return List.of(
                new TutorEvent(
                        "plan",
                        "say",
                        null,
                        "You asked for this: "
                                + asked.replaceAll("[.]+$", "")
                                + ". We will treat it as a project, not a puzzle. First a plan, then architecture on the board, then a Spring API, then the Angular client.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "plan-board",
                        "board_write",
                        true,
                        null,
                        "text",
                        "Lesson Outline 1. Architecture & Request Flow 2. Spring Boot Project Setup 3. Angular Client",
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "arch",
                        "say",
                        null,
                        "The browser runs Angular. It sends HTTP JSON to a Spring Boot controller. The controller is a thin HTTP layer. It returns a greeting record. Keep the UI and the API on opposite sides of that arrow.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "box-ui",
                        "board_write",
                        true,
                        null,
                        "box",
                        "Angular frontend (port 4200) HttpClient JSON",
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "arrow",
                        "board_write",
                        true,
                        null,
                        "arrow",
                        "Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE",
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "box-api",
                        "board_write",
                        true,
                        null,
                        "box",
                        "Spring Boot REST layer (port 8080) GreetingController",
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "java-intro",
                        "say",
                        null,
                        "Here is a tiny controller. One mapping, one record. Notice the path and the return type. I will type it in Java, then highlight the mapping.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "java-code",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        "java",
                        controller,
                        "auto",
                        null,
                        "backend/src/main/java/com/example/demo/GreetingController.java"),
                new TutorEvent(
                        "java-mark",
                        "highlight",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        List.of(8, 10, 12),
                        null),
                new TutorEvent(
                        "ts-intro",
                        "say",
                        null,
                        "Switch files. The Angular service injects HttpClient and calls that same path. The type of the JSON matches the Java record.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "ts-code",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        "typescript",
                        service,
                        "auto",
                        null,
                        "frontend/src/app/greeting.service.ts"),
                new TutorEvent(
                        "ts-mark",
                        "highlight",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        List.of(8, 11),
                        null),
                new TutorEvent(
                        "py-intro",
                        "say",
                        null,
                        "Spring and Angular cannot run in this browser. Here is Two Sum in Python, a self-contained snippet. I will run it so you can see the indices.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "py-code",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        "python",
                        python,
                        "auto",
                        null,
                        "examples/two_sum.py"),
                new TutorEvent("py-run", "run", null, null, null, null, null, null, null, null, null),
                new TutorEvent(
                        "py-out",
                        "say",
                        null,
                        "The run printed [0, 1]. Index 0 is 2 and index 1 is 7, and they add up to 9.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "check",
                        "ask_user",
                        null,
                        "If Angular called /api/hello instead, what would break first: the TypeScript compile, or the HTTP response?",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                say(
                        "wrap",
                        "That is the check-in. The HTTP call fails first; TypeScript still compiles. Next time we can go deeper on the contract."));
    }
}
