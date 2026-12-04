package com.aitutor.llm;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.aitutor.event.TutorEvent;
import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.project.ImportedFile;
import com.aitutor.project.StudentProject;

/** Deterministic Python HTTP-API lesson used when no LLM key is configured. */
public final class MockLesson {

    static final String HELLO_FILE = "examples/hello_api.py";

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
        if (snapshot != null && "run_result".equalsIgnoreCase(snapshot.reason())) {
            return describeRunThenContinue(topic, snapshot, project);
        }
        LessonSnapshot.FileSnap python = pythonFile(snapshot);
        LessonSnapshot.LastRun lastRun = snapshot == null ? null : snapshot.lastRun();
        boolean runFailed = lastRun != null && lastRun.failed();
        String student = python == null || python.content() == null ? "" : python.content();
        boolean changed = python != null && python.changed();
        boolean hasHello = student.contains("== \"/hello\"") || student.contains("== '/hello'");
        boolean hasHandler = student.contains("def handle") && student.contains("def call");
        boolean hasJson = student.contains("json.dumps");
        boolean has404 = student.contains("404");
        boolean didExercise = hasPath(student, "/time") || hasPath(student, "/square");
        boolean looksWorking = hasHello && hasHandler && hasJson && has404 && !runFailed;

        if (python == null) {
            return reviewImported(snapshot, project);
        }
        if (didExercise && looksWorking) {
            List<TutorEvent> events = new ArrayList<>();
            events.add(say(
                    "review-ok",
                    "Nice work. You added a new path and kept JSON responses. I will run it so we can read the status line together."));
            events.add(run("review-run"));
            events.add(say(
                    "review-out",
                    "Look for 200 and a JSON body on your new path. Unknown paths should still print 404."));
            return List.copyOf(events);
        }
        if (!changed && looksWorking) {
            return List.of(say(
                    "review-ok",
                    "Your /hello handler still returns JSON. When you are ready, add a /time or /square path, run it, then press Check my code again."));
        }
        if (looksWorking && !didExercise) {
            return List.of(
                    say(
                            "review-hint",
                            "Hint first: copy the /hello branch. Add another path next to it, return 200 and a JSON object, and keep the 404 fallback for everything else."),
                    board("review-board", "text", "Hint: new path, then 404", true));
        }

        String hint;
        String board;
        if (runFailed) {
            hint =
                    "The run failed. Hint first: read the traceback. Check colons, indentation, and that handle still returns status, reason, and a dict.";
            board = "Hint: traceback first";
        } else if (!hasHello || !hasHandler) {
            hint =
                    "Hint first: keep a handle function that checks the path. /hello should return 200 and a JSON message.";
            board = "Hint: path == /hello";
        } else if (!has404) {
            hint =
                    "Hint first: after the known paths, return 404 with a JSON error so unknown URLs are not silent.";
            board = "Hint: fallback 404";
        } else {
            hint =
                    "Hint first: call() should print the GET path, the status, then json.dumps of the body, so the terminal shows a real HTTP-style response.";
            board = "Hint: print status + JSON";
        }
        List<TutorEvent> events = new ArrayList<>();
        events.add(say("review-hint", hint));
        events.add(board("review-board", "text", board, true));
        events.add(say(
                "review-fix-say",
                "Here is the working /hello API again. Watch the path check, then we will run it."));
        events.add(code("review-code", helloApiPython()));
        events.add(mark("review-mark", List.of(13, 14, 15, 25)));
        events.add(run("review-run"));
        events.add(say(
                "review-out",
                "Fixed. GET /hello prints 200 OK and a JSON message. Unknown paths print 404."));
        return List.copyOf(events);
    }

    private static List<TutorEvent> describeRunThenContinue(
            String topic, LessonSnapshot snapshot, StudentProject project) {
        LessonSnapshot.LastRun run = snapshot.lastRun();
        List<TutorEvent> events = new ArrayList<>();
        events.add(say("run-result", describeRun(run)));
        List<TutorEvent> rest = remaining(topic, snapshot.lastEventId(), project);
        if (!rest.isEmpty() && "say".equals(rest.getFirst().type())) {
            rest = rest.subList(1, rest.size());
        }
        events.addAll(rest);
        return List.copyOf(events);
    }

    static String describeRun(LessonSnapshot.LastRun run) {
        if (run == null) {
            return "I did not receive a run result, so I will not invent stdout or a plot.";
        }
        if (run.failed()) {
            String err = run.stderr() == null || run.stderr().isBlank() ? run.status() : run.stderr();
            return "The run failed (" + run.status() + "). " + clipSay(err)
                    + " I will not claim a plot appeared. Next I will fix the code.";
        }
        int figures = run.figureCount();
        if (figures > 0) {
            return "The run succeeded. " + figures + (figures == 1 ? " figure is" : " figures are")
                    + " in the terminal. I will not invent extra plots.";
        }
        String out = run.stdout() == null || run.stdout().isBlank() ? "There was no printed output and no figure."
                : clipSay(run.stdout());
        return "The run succeeded with 0 figures. " + out;
    }

    private static String clipSay(String text) {
        String value = text.replace('\n', ' ').strip();
        return value.length() <= 180 ? value : value.substring(0, 180);
    }

    public static String helloApiIntroPython() {
        return """
                import json
                from urllib.parse import urlparse


                def handle(method, raw_path):
                    parsed = urlparse(raw_path)
                    path = parsed.path

                    if method != "GET":
                        return 405, "Method Not Allowed", {"error": "use GET"}

                    if path == "/hello":
                        return 200, "OK", {"message": "Hello, world!"}

                    return 404, "Not Found", {"error": "unknown path"}


                def call(path):
                    status, reason, payload = handle("GET", path)
                    print(f"GET {path}")
                    print(f"-> {status} {reason}")
                    print(json.dumps(payload))
                    print()


                print("Calling the /hello endpoint:")
                call("/hello")
                """;
    }

    public static String helloApiPython() {
        return """
                import json
                from urllib.parse import parse_qs, urlparse


                def handle(method, raw_path):
                    parsed = urlparse(raw_path)
                    path = parsed.path
                    query = parse_qs(parsed.query)

                    if method != "GET":
                        return 405, "Method Not Allowed", {"error": "use GET"}

                    if path == "/hello":
                        name = query.get("name", ["world"])[0]
                        return 200, "OK", {"message": f"Hello, {name}!"}

                    if path == "/add":
                        try:
                            a = int(query.get("a", ["0"])[0])
                            b = int(query.get("b", ["0"])[0])
                        except ValueError:
                            return 400, "Bad Request", {"error": "a and b must be integers"}
                        return 200, "OK", {"sum": a + b}

                    return 404, "Not Found", {"error": "unknown path"}


                def call(path):
                    status, reason, payload = handle("GET", path)
                    print(f"GET {path}")
                    print(f"-> {status} {reason}")
                    print(json.dumps(payload))
                    print()


                print("Calling /hello, a name query, /add, and a missing path:")
                call("/hello")
                call("/hello?name=Mohsen")
                call("/add?a=2&b=3")
                call("/missing")
                """;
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

    private static boolean hasPath(String source, String path) {
        return source.contains("\"" + path + "\"") || source.contains("'" + path + "'");
    }

    private static TutorEvent code(String id, String python) {
        return new TutorEvent(
                id, "editor_type", null, null, null, null, "python", python, 80, null, HELLO_FILE);
    }

    private static TutorEvent mark(String id, List<Integer> lines) {
        return new TutorEvent(id, "highlight", null, null, null, null, null, null, null, lines, null);
    }

    private static TutorEvent say(String id, String text) {
        return new TutorEvent(id, "say", null, text, null, null, null, null, null, null, null);
    }

    private static TutorEvent board(String id, String mode, String content, Boolean parallel) {
        return board(id, mode, content, parallel, null);
    }

    private static TutorEvent board(String id, String mode, String content, Boolean parallel, String emphasis) {
        return new TutorEvent(id, "board_write", parallel, null, mode, content, null, null, null, null, null, emphasis);
    }

    private static TutorEvent run(String id) {
        return new TutorEvent(id, "run", null, null, null, null, null, null, null, null, null);
    }

    public static List<TutorEvent> projectLesson(String topic) {
        return projectLesson(topic, null);
    }

    public static List<TutorEvent> projectLesson(String topic, StudentProject project) {
        if (project != null && project.present()) {
            return importedProjectLesson(topic, project);
        }
        if (isPlotTopic(topic)) {
            return plotLesson(topic);
        }
        return pythonHttpLesson(topic);
    }

    private static boolean isPlotTopic(String topic) {
        if (topic == null || topic.isBlank()) {
            return false;
        }
        String text = topic.toLowerCase(Locale.ROOT);
        return text.matches("(?s).*\\b(plot|plots|graph|graphs|wavefunction|wavefunctions|psi_n)\\b.*")
                || (text.contains("draw")
                        && (text.contains("psi") || text.contains("well") || text.contains("curve")));
    }

    private static List<TutorEvent> plotLesson(String topic) {
        String asked = topic == null || topic.isBlank() ? "this function" : topic.strip();
        String plot =
                "{\"title\":\"Infinite well\",\"xLabel\":\"x\",\"yLabel\":\"psi\",\"xMin\":0,\"xMax\":1,\"series\":["
                        + "{\"label\":\"n=1\",\"expr\":\"sqrt(2)*sin(pi*x)\",\"color\":\"blue\"},"
                        + "{\"label\":\"n=2\",\"expr\":\"sqrt(2)*sin(2*pi*x)\",\"color\":\"green\"},"
                        + "{\"label\":\"V\",\"points\":[[0,3],[0,0],[1,0],[1,3]],\"color\":\"ink\"},"
                        + "{\"label\":\"E1\",\"y\":1.5,\"style\":\"hline\",\"color\":\"orange\"}]}";
        List<TutorEvent> events = new ArrayList<>();
        String well =
                "{\"title\":\"Well walls\",\"shapes\":["
                        + "{\"type\":\"rect\",\"x\":8,\"y\":12,\"w\":8,\"h\":72,\"color\":\"ink\"},"
                        + "{\"type\":\"rect\",\"x\":84,\"y\":12,\"w\":8,\"h\":72,\"color\":\"ink\"},"
                        + "{\"type\":\"line\",\"x1\":16,\"y1\":84,\"x2\":84,\"y2\":84,\"color\":\"ink\"},"
                        + "{\"type\":\"text\",\"x\":50,\"y\":94,\"label\":\"V=∞\"}]}";
        events.add(say("plan", "You asked for " + asked + ". I will draw the first two wavefunctions on the board."));
        events.add(board("plan-board", "text", "psi_n(x) on [0, 1]", true, "definition"));
        events.add(board("plan-eq", "text", "$\\psi_n = \\sqrt{2}\\sin(n\\pi x)$", true, "formula"));
        events.add(board("plan-page", "new_page", "", null));
        events.add(say(
                "plot-say",
                "n equals 1 is the ground state. n equals 2 has a node in the middle. The walls are the potential, and the orange line is the first energy."));
        events.add(board("well-draw", "draw", well, true));
        events.add(board("well-plot", "plot", plot, true));
        events.add(say(
                "wrap",
                "The board is the picture. Higher n oscillates faster and sits at a higher energy."));
        return List.copyOf(events);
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

    private static List<TutorEvent> pythonHttpLesson(String topic) {
        String asked = topic == null || topic.isBlank() ? "a tiny HTTP API" : topic.strip();
        String goal = asked.replaceAll("[.]+$", "");
        List<TutorEvent> events = new ArrayList<>();
        events.add(say("plan", openingLine(goal)));
        events.add(board("plan-board", "text", "HTTP API outline", true, "definition"));
        events.add(board("plan-1", "text", "1. Request to handler", true));
        events.add(board("plan-2", "text", "2. JSON status 200", true));
        events.add(board("plan-3", "text", "3. You add a new path", true));
        events.add(board("arch-clear", "new_page", "", null));
        events.add(say(
                "arch",
                "A client sends a request. A handler reads the method and path. It returns a status code and a JSON body."));
        events.add(
                board(
                        "arch-draw",
                        "draw",
                        "{\"title\":\"Request flow\",\"shapes\":["
                                + "{\"type\":\"rect\",\"x\":6,\"y\":28,\"w\":26,\"h\":22,\"label\":\"client\",\"color\":\"purple\"},"
                                + "{\"type\":\"arrow\",\"x1\":34,\"y1\":39,\"x2\":46,\"y2\":39},"
                                + "{\"type\":\"rect\",\"x\":48,\"y\":28,\"w\":28,\"h\":22,\"label\":\"handler\"},"
                                + "{\"type\":\"arrow\",\"x1\":62,\"y1\":52,\"x2\":62,\"y2\":64},"
                                + "{\"type\":\"rect\",\"x\":48,\"y\":66,\"w\":28,\"h\":22,\"label\":\"JSON 200\",\"color\":\"green\"}]}",
                        true));
        events.add(board("box-req", "box", "GET /hello", true, "definition"));
        events.add(board("arrow-in", "arrow", "request -> handler", true));
        events.add(board("box-handler", "box", "handler", true));
        events.add(board("arrow-out", "arrow", "handler -> JSON", true));
        events.add(board("box-json", "box", "JSON 200", true, "result"));
        events.add(say(
                "basics",
                "Four pieces: the HTTP method, the path, the status code, and JSON. GET /hello should come back 200 with a message."));
        events.add(board("basics-method", "text", "method: GET", true, "definition"));
        events.add(board("basics-path", "text", "path: /hello", true, "definition"));
        events.add(board("basics-status", "text", "status: 200 OK", true, "result"));
        events.add(board("basics-eq", "text", "$200 \\Rightarrow \\text{success}$", true, "formula"));
        events.add(board("basics-json", "text", "body: JSON", true, "definition"));
        events.add(say(
                "hello-intro",
                "I will type one Python file. handle looks at the path. call prints the status and JSON so we can see the response."));
        events.add(new TutorEvent(
                "hello-code",
                "editor_type",
                true,
                null,
                null,
                null,
                "python",
                helloApiIntroPython(),
                "auto",
                null,
                HELLO_FILE));
        events.add(mark("hello-mark", List.of(12, 13, 21, 22)));
        events.add(run("hello-run"));
        events.add(say(
                "hello-out",
                "The terminal shows GET /hello, then 200 OK, then a JSON message. That is the response for a successful endpoint."));
        events.add(say(
                "harder-intro",
                "Next we read a query string. /hello?name=Mohsen should greet Mohsen. /add?a=2&b=3 should return a sum. Unknown paths stay 404."));
        events.add(board("q-name", "text", "/hello?name=Mohsen greets Mohsen", true, "definition"));
        events.add(board("q-add", "text", "/add?a=2&b=3 returns a sum", true, "result"));
        events.add(new TutorEvent(
                "harder-code",
                "editor_type",
                true,
                null,
                null,
                null,
                "python",
                helloApiPython(),
                "auto",
                null,
                HELLO_FILE));
        events.add(mark("harder-mark", List.of(14, 15, 17, 23, 25)));
        events.add(run("harder-run"));
        events.add(say(
                "harder-out",
                "200 with Hello, Mohsen. 200 with sum 5. 404 for /missing. The status line and the JSON body are the contract."));
        events.add(board("recap-clear", "new_page", "", null));
        events.add(say(
                "recap",
                "Recap: a request hits a path. The handler returns JSON and a status. You can add more paths the same way."));
        events.add(board("recap-board", "text", "Recap", true, "definition"));
        events.add(board("recap-1", "text", "GET + path → JSON + status", true, "result"));
        events.add(board("recap-2", "text", "You add /time or /square", true));
        events.add(new TutorEvent(
                "check",
                "ask_user",
                null,
                "Now you try: add a /time endpoint or /square?n=4, keep JSON, and return 404 for unknown paths. Run it, then press Check my code. I will hint first. I will not dump a full solution.",
                null,
                null,
                null,
                null,
                null,
                null,
                null));
        events.add(say(
                "wrap",
                "That is the check-in. Keep going on hello_api.py. Check my code gives a hint if you get stuck."));
        return List.copyOf(events);
    }

    private static String openingLine(String goal) {
        if (looksLikeJavaStack(goal)) {
            return "You asked for this: "
                    + goal
                    + ". Spring is the same idea: a path, a handler, JSON. This classroom runs Python, so we will build a tiny /hello endpoint you can actually run.";
        }
        return "You asked for this: "
                + goal
                + ". By the end you will have a /hello endpoint that returns JSON, then we will add a query parameter and you will try a new path.";
    }

    private static boolean looksLikeJavaStack(String topic) {
        String text = topic.toLowerCase(Locale.ROOT);
        return text.contains("java") || text.contains("spring") || text.contains("angular");
    }
}
