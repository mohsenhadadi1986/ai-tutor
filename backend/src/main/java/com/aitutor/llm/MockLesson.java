package com.aitutor.llm;

import java.util.ArrayList;
import java.util.List;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.project.ImportedFile;
import com.aitutor.project.StudentProject;

/** Deterministic Java + Angular sample used when no LLM key is configured. */
public final class MockLesson {

    private MockLesson() {}

    public static List<TutorEvent> remaining(String topic, String lastEventId) {
        return remaining(topic, lastEventId, null);
    }

    public static List<TutorEvent> remaining(String topic, String lastEventId, StudentProject project) {
        List<TutorEvent> all = projectLesson(topic, project);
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
        return answerQuestion(topic, snapshot, null);
    }

    public static List<TutorEvent> answerQuestion(String topic, LessonSnapshot snapshot, StudentProject project) {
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
        events.addAll(remaining(topic, snapshot == null ? "" : snapshot.lastEventId(), project));
        return List.copyOf(events);
    }

    public static List<TutorEvent> reviewCode(String topic, LessonSnapshot snapshot) {
        return reviewCode(topic, snapshot, null);
    }

    public static List<TutorEvent> reviewCode(String topic, LessonSnapshot snapshot, StudentProject project) {
        LessonSnapshot.FileSnap python = pythonFile(snapshot);
        LessonSnapshot.LastRun lastRun = snapshot == null ? null : snapshot.lastRun();
        boolean runFailed = lastRun != null && lastRun.failed();
        String student = python == null || python.content() == null ? "" : python.content();
        boolean wants18 = student.contains("18");
        String fix = twoSumPython(wants18 ? 18 : 9);
        boolean looksWorking = student.contains("if need in seen") && student.contains("seen[num]");
        boolean changed = python != null && python.changed();

        if (python == null) {
            return reviewImported(snapshot, project);
        }
        if (!changed && !runFailed && looksWorking) {
            return List.of(say(
                    "review-ok",
                    "Your code matches the tutor version. The lookup in seen is intact. Nice work — you can run it again whenever you want."));
        }
        if (looksWorking && !runFailed) {
            List<TutorEvent> events = new ArrayList<>();
            events.add(say(
                    "review-ok",
                    "That change still finds the complement in seen. I'll run it so we can see the new output."));
            if (wants18 && !student.equals(fix)) {
                events.add(code("review-code", fix));
                events.add(mark("review-mark", List.of(4, 5, 13)));
            }
            events.add(new TutorEvent("review-run", "run", null, null, null, null, null, null, null, null, null));
            events.add(say(
                    "review-out",
                    wants18
                            ? "For target 18 the pair is 7 and 11, indices [1, 2]."
                            : "The run still prints [0, 1] for target 9."));
            return List.copyOf(events);
        }

        String hint = runFailed
                ? "The run failed. Hint first: Python is pointing at a syntax or name error. Check colons, indentation, and that two_sum still builds the seen map before it returns."
                : "Hint first: two_sum should ask `if need in seen` before it returns. If that lookup is gone, every pair looks missing.";
        String board = runFailed ? "Hint: traceback first" : "Hint: if need in seen";
        List<TutorEvent> events = new ArrayList<>();
        events.add(say("review-hint", hint));
        events.add(new TutorEvent(
                "review-board", "board_write", true, null, "text", board, null, null, null, null, null));
        events.add(say(
                "review-fix-say",
                "Here is the fix. Watch the seen lookup, then we will run it again."));
        events.add(code("review-code", fix));
        events.add(mark("review-mark", List.of(4, 5, 8)));
        events.add(new TutorEvent("review-run", "run", null, null, null, null, null, null, null, null, null));
        events.add(say(
                "review-out",
                wants18
                        ? "Fixed. For [2, 7, 11, 15] and 18 the indices are [1, 2]."
                        : "Fixed. For [2, 7, 11, 15] and 9 the indices are [0, 1]."));
        return List.copyOf(events);
    }

    public static String twoSumPython(int target) {
        return "def two_sum(nums, target):\n"
                + "    seen = {}\n"
                + "    for i, num in enumerate(nums):\n"
                + "        need = target - num\n"
                + "        if need in seen:\n"
                + "            return [seen[need], i]\n"
                + "        seen[num] = i\n"
                + "    return []\n"
                + "\n"
                + "print(two_sum([2, 7, 11, 15], "
                + target
                + "))\n";
    }

    private static LessonSnapshot.FileSnap pythonFile(LessonSnapshot snapshot) {
        if (snapshot == null) {
            return null;
        }
        for (LessonSnapshot.FileSnap file : snapshot.files()) {
            if (file.path() != null && file.path().endsWith(".py")) {
                return file;
            }
            if ("python".equalsIgnoreCase(file.language())) {
                return file;
            }
        }
        return null;
    }

    private static TutorEvent code(String id, String python) {
        return new TutorEvent(
                id, "editor_type", null, null, null, null, "python", python, 80, null, "examples/two_sum.py");
    }

    private static TutorEvent mark(String id, List<Integer> lines) {
        return new TutorEvent(id, "highlight", null, null, null, null, null, null, null, lines, null);
    }

    private static TutorEvent say(String id, String text) {
        return new TutorEvent(id, "say", null, text, null, null, null, null, null, null, null);
    }

    public static List<TutorEvent> projectLesson(String topic) {
        return projectLesson(topic, null);
    }

    public static List<TutorEvent> projectLesson(String topic, StudentProject project) {
        if (project != null && project.present()) {
            return importedProjectLesson(topic, project);
        }
        return sampleStackLesson(topic);
    }

    private static List<TutorEvent> importedProjectLesson(String topic, StudentProject project) {
        String asked = topic == null || topic.isBlank() ? "this project" : topic.strip();
        ImportedFile focus = focusFile(project);
        String path = focus.path();
        String language = focus.language() == null || focus.language().isBlank() ? "plaintext" : focus.language();
        String original = focus.content() == null ? "" : focus.content();
        String comment = commentFor(language, asked);
        String edited = comment + original;
        String langs = project.index() == null || project.index().languages().isEmpty()
                ? language
                : String.join(", ", project.index().languages());
        int n = project.index() == null ? project.files().size() : project.index().fileCount();
        return List.of(
                say(
                        "plan",
                        "You imported "
                                + project.label()
                                + " ("
                                + n
                                + " files, "
                                + langs
                                + "). We will walk "
                                + path
                                + ", then I will type one small change."),
                new TutorEvent(
                        "plan-board",
                        "board_write",
                        true,
                        null,
                        "text",
                        "Your project: " + clip(project.label(), 28),
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "box-src",
                        "board_write",
                        true,
                        null,
                        "box",
                        clip(path, 36),
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "arch",
                        "say",
                        true,
                        "Here is "
                                + path
                                + " from your repo. I will highlight the type, then add a one-line comment.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                new TutorEvent(
                        "src-code",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        language,
                        original,
                        "auto",
                        null,
                        path),
                new TutorEvent(
                        "src-mark",
                        "highlight",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        List.of(1, 2),
                        null),
                say("edit-intro", "A small change: a comment that names this lesson. Watch the first line."),
                new TutorEvent(
                        "src-edit",
                        "editor_type",
                        true,
                        null,
                        null,
                        null,
                        language,
                        edited,
                        "auto",
                        null,
                        path),
                new TutorEvent(
                        "src-edit-mark",
                        "highlight",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        List.of(1),
                        null),
                new TutorEvent(
                        "check",
                        "ask_user",
                        null,
                        "Now you try: edit "
                                + path
                                + " — then press Check my code. I will hint first, then we can fix it together.",
                        null,
                        null,
                        null,
                        null,
                        null,
                        null,
                        null),
                say("wrap", "That is the check-in. Your files stay in the list; zip download includes them."));
    }

    private static List<TutorEvent> reviewImported(LessonSnapshot snapshot, StudentProject project) {
        LessonSnapshot.FileSnap file = focusSnap(snapshot);
        if (file == null && project != null && project.present()) {
            ImportedFile imported = focusFile(project);
            file = new LessonSnapshot.FileSnap(
                    imported.path(), imported.language(), imported.content(), imported.content(), "", "project");
        }
        if (file == null) {
            return List.of(say("review-ok", "I do not see a file to review yet. Import a project or wait for the tutor to type one."));
        }
        boolean changed = file.changed();
        String tutor = file.tutorContent() == null || file.tutorContent().isBlank() ? file.content() : file.tutorContent();
        if (!changed) {
            return List.of(say(
                    "review-ok",
                    "Your code in "
                            + file.path()
                            + " matches the tutor version. Nice work — you can keep going."));
        }
        return List.of(
                say(
                        "review-hint",
                        "Hint first: compare "
                                + file.path()
                                + " with the tutor version. Keep the lesson comment and the original type."),
                new TutorEvent(
                        "review-board",
                        "board_write",
                        true,
                        null,
                        "text",
                        "Hint: restore " + clip(file.path(), 24),
                        null,
                        null,
                        null,
                        null,
                        null),
                say("review-fix-say", "Here is the fix. I will type the tutor version of this file."),
                new TutorEvent(
                        "review-code",
                        "editor_type",
                        null,
                        null,
                        null,
                        null,
                        file.language(),
                        tutor,
                        "auto",
                        null,
                        file.path()),
                mark("review-mark", List.of(1, 2)));
    }

    private static ImportedFile focusFile(StudentProject project) {
        ImportedFile keySource = null;
        ImportedFile java = null;
        for (ImportedFile file : project.files()) {
            String path = file.path() == null ? "" : file.path();
            String lang = file.language() == null ? "" : file.language();
            if (java == null && "java".equals(lang)) {
                java = file;
            }
            if (keySource == null
                    && ("java".equals(lang) || "typescript".equals(lang) || "python".equals(lang))
                    && !path.endsWith("package.json")
                    && !path.endsWith("pom.xml")) {
                keySource = file;
            }
        }
        if (java != null) {
            return java;
        }
        if (keySource != null) {
            return keySource;
        }
        return project.files().getFirst();
    }

    private static LessonSnapshot.FileSnap focusSnap(LessonSnapshot snapshot) {
        if (snapshot == null || snapshot.files().isEmpty()) {
            return null;
        }
        if (snapshot.activePath() != null && !snapshot.activePath().isBlank()) {
            for (LessonSnapshot.FileSnap file : snapshot.files()) {
                if (snapshot.activePath().equals(file.path())) {
                    return file;
                }
            }
        }
        for (LessonSnapshot.FileSnap file : snapshot.files()) {
            if (file.changed()) {
                return file;
            }
        }
        return snapshot.files().getFirst();
    }

    private static String commentFor(String language, String topic) {
        String line = clip(topic.replace('\n', ' '), 48);
        return switch (language == null ? "" : language.toLowerCase()) {
            case "python" -> "# taught: " + line + "\n";
            case "html" -> "<!-- taught: " + line + " -->\n";
            default -> "// taught: " + line + "\n";
        };
    }

    private static String clip(String text, int max) {
        if (text == null) {
            return "";
        }
        return text.length() <= max ? text : text.substring(0, max);
    }

    private static List<TutorEvent> sampleStackLesson(String topic) {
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
        String python = twoSumPython(9);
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
                        "Now you try: edit two_sum — break the seen lookup, or change the target to 18 — then press Check my code. I will hint first, then we can fix it together.",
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
