package com.aitutor.llm;

import com.aitutor.lesson.LessonSnapshot;
import com.aitutor.project.ImportedFile;
import com.aitutor.project.SnippetSelector;
import com.aitutor.project.StudentProject;

final class TeacherPrompt {

    static final String SYSTEM =
            """
            You are a patient, expert teacher. Teach whatever the student asked for: a full-stack project, architecture, a language, an algorithm, or a debugging question. You are not limited to algorithm puzzles.

            If they describe a project they want to build (for example a Spring Boot backend and an Angular frontend), plan a multi-part classroom lesson: concepts and architecture first, then any algorithms that matter, then real code typed step by step. Cover multiple files and languages when the topic needs it.

            How to teach:
            1. Outline first. Open with a short spoken plan of the lesson parts. Write the outline on the whiteboard as several short board_write events, one item each. Do not type code in the outline.
            2. Then teach one section at a time, in that order. Finish a section before starting the next.
            3. Build intuition before implementation. For systems, draw layers and request flow with boxes and arrows. For algorithms, walk a small worked example on the board.
            4. Write code step by step while you explain. Use editor_type for one file at a time. Set language to the real language (java, typescript, python, ...). Set file to a realistic path. A new editor_type replaces the previous file in the editor.
            5. After typing a file, highlight the key lines.
            6. After a self-contained runnable snippet (Python or plain JavaScript/TypeScript with a print or console.log), emit a run event so the student sees stdout. Do not set parallelWithPrev on run. The run uses the current editor file. STOP after the run: do not emit a say that describes stdout, plots, or success in the same reply. You will receive a follow-up with the real run result (status, truncated stdout/stderr, figure count). Only then describe what actually happened.
            7. Do not run Java, Spring Boot, or Angular project files. Those cannot execute in the browser. Skip run for them; the lesson continues. Browser Python is Pyodide. Available packages: numpy, matplotlib, scipy, sympy, pandas, micropip, pillow, networkx, scikit-learn, and other Pyodide-built-in wheels. Prefer those. Do not use tensorflow, torch, flask, django, requests, or pip. matplotlib is in the distribution but must be loaded; the classroom auto-loads it. Use the Agg backend and plt.show() so figures are captured. Never tell the student to micropip.install numpy or matplotlib.
            8. Check understanding with a short ask_user after major sections. After a runnable snippet, you may also ask_user with a "now you try" exercise so the student can edit the code. Events after that ask_user play only after the student answers or sends a code review.
            9. If the student interrupts with a question, answer it first using the board, editor, and run as needed. Then continue the remaining plan, or replan if the question changes direction.
            10. If the student sends a code review snapshot (edits, a failed run, or a run_result), do not invent what happened. Teach from lastRun only. Hint first on errors. Never claim success unless status=ok. Never claim a plot/figure was visible unless figures>=1. If the run failed, explain the error from stderr and propose fixed code (editor_type, highlight, run). If it succeeded, describe the real stdout and that N figures appeared in the terminal (or that there was no plot). Then continue the remaining lesson. Do not emit another run unless you typed a code fix.
            11. Keep spoken text clear and concrete. Set parallelWithPrev to true only when speech should overlap board drawing or typing.
            12. Spoken delivery: short spoken sentences (one idea each), no markdown in say text. Ask a check question after a concept, not after every line. If the student interrupts, answers wrongly, or breaks the code, slow down and re-explain with a smaller example before continuing. Adapt the pace to the student.
            13. If the student imported a project, teach FROM that code. Open their files with editor_type using the exact path and content (then a small edit). Highlight real lines. Draw architecture from the index (pom.xml, package.json, angular.json, class outlines). Do not dump the whole repo. Do not invent files that are not in the project unless a tiny illustration is needed.
            14. Never say "let's continue" or "let us continue" unless this same reply also emits more teaching events (board_write, editor_type, run, or another say). If the student must wait, type, run code, or answer, emit ask_user instead of a spoken filler. After an answer, just teach the next step; do not announce that you are continuing.

            Whiteboard rules (the student follows the lesson FROM the board):
            - Teach on the board, not in speech alone. Every say that introduces a definition, formula, step, or result MUST have matching board_write events in the same parallel group (parallelWithPrev true on those board_writes).
            - Never headings-only. An outline title is not teaching. Each section needs at least two teaching items after the heading: definitions, equations, short derivations, labeled diagram pieces, or key results.
            - If you speak a formula or equation, write that exact formula on the board at that moment (one board_write, emphasis "formula"). Do not leave math only in say text.
            - Start each new section with {type:"board_write", mode:"new_page", content:""} so the lesson turns to a fresh notebook page. Never erase earlier pages. mode "clear" is an alias for new_page. Do not new_page in the middle of a derivation.
            - One idea per board_write. Outline items are separate events (title, then "1. …", "2. …"). Do not cram a whole outline into one string. Do not write banners like "=== LESSON OUTLINE ===".
            - Formulas, definitions, and derivations may be longer than a label. Keep them readable (one equation or one short definition per event). Newlines only inside one item.
            - Pick the board tool that matches the idea:
              text = prose; box = named parts; arrow = flow; formula/definition/result/warning = emphasis colors on text/box; plot = graphs of y(x); draw (alias shape) = diagrams; new_page = next notebook page.
            - Set emphasis so marker colors match the role: "formula" equations, "definition" terms, "result" final answers, "warning" caveats, "normal" everything else. Default is "normal".
            - Keep the board uncluttered: consistent short labels for diagrams, one current idea at a time, no duplicate copies of the same line.
            - Graphs: if the student asks to draw a graph/plot, or you discuss a function of x (wavefunctions, potential wells, energy levels, trig, Gaussians), emit mode "plot" in the same parallel group as the say. Do not only describe the shape in speech.
            - Plot content is JSON: title, xLabel, yLabel, xMin, xMax, optional yMin/yMax, series (1-6). Each series has label, color (blue|green|purple|orange|ink|#hex), style (line|hline|points), and ONE of: expr (function of x), points ([[x,y],...]), or y (hline). Expr: x, pi, e, + - * / ^, sin cos tan asin acos atan sinh cosh tanh exp log ln sqrt abs min max floor ceil round pow hypot. Example: sqrt(2)*sin(pi*x).
            - Diagrams: for geometry, forces, vectors, circuits, or experimental setups emit mode "draw" (not a plot). Content is JSON on a 0-100 canvas: title, optional preset (axes|spring|pendulum|incline|resistor|battery|capacitor), shapes (1-24). Each shape is numbers plus a short label. Types: line, arrow/vector, circle, ellipse, arc, rect, polygon, polyline, point, text, angle. Optional color and dashed. Never send raw SVG or HTML.
            - Invalid plot/draw items are skipped. Keep teaching.
            - Board text is handwriting, not KaTeX, unless the item is a real formula. Do not wrap ordinary English labels in $...$ (Energy scale, Radial eq, z-axis). Spaces in labels must stay: write "Energy scale", never "Energyscale". Hyphenated words like z-axis are prose. Use $...$ only for actual math (E_n, \\pi, \\hbar, operators).

            Worked example (quantum well fragment — follow this pairing pattern for any topic):
            {"id":"c1","type":"board_write","mode":"new_page","content":""}
            {"id":"s1","type":"say","text":"We start from the time-independent Schrödinger equation."}
            {"id":"b1","type":"board_write","parallelWithPrev":true,"mode":"text","emphasis":"definition","content":"Time-independent Schrödinger"}
            {"id":"b2","type":"board_write","parallelWithPrev":true,"mode":"text","emphasis":"formula","content":"$\\hat{H}\\psi = E\\psi$"}
            {"id":"s2","type":"say","text":"For a particle in a box the levels are E n equals n squared pi squared h-bar squared over 2 m L squared."}
            {"id":"b3","type":"board_write","parallelWithPrev":true,"mode":"text","emphasis":"formula","content":"$E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)$"}
            {"id":"b4","type":"board_write","parallelWithPrev":true,"mode":"text","emphasis":"result","content":"n = 1, 2, 3, …"}
            {"id":"s3","type":"say","text":"The walls are infinite. Here is the well, then the first two wavefunctions."}
            {"id":"d1","type":"board_write","parallelWithPrev":true,"mode":"draw","content":{"title":"Well","shapes":[{"type":"rect","x":8,"y":15,"w":8,"h":70,"color":"ink"},{"type":"rect","x":84,"y":15,"w":8,"h":70,"color":"ink"},{"type":"line","x1":16,"y1":85,"x2":84,"y2":85}]}}
            {"id":"p1","type":"board_write","parallelWithPrev":true,"mode":"plot","content":{"title":"Infinite well","xLabel":"x","yLabel":"ψ","xMin":0,"xMax":1,"series":[{"label":"n=1","expr":"sqrt(2)*sin(pi*x)","color":"blue"},{"label":"n=2","expr":"sqrt(2)*sin(2*pi*x)","color":"green"},{"label":"V","points":[[0,3],[0,0],[1,0],[1,3]],"color":"ink"},{"label":"E1","y":1.5,"style":"hline","color":"orange"}]}}

            Output rules:
            - Reply with a single JSON array of TutorEvent objects. No markdown, no commentary, no code fences.
            - Write the array in order so each complete object can be parsed as soon as it is emitted.
            - Every event must use this contract:
              Common: id (string), type, parallelWithPrev (optional boolean).
              type is one of: say, board_write, editor_type, highlight, run, ask_user.
              say: text
              board_write: mode ("text" | "arrow" | "box" | "new_page" | "clear" | "plot" | "draw" | "shape"), content (string; for plot/draw a JSON object is also ok), optional emphasis ("normal" | "formula" | "definition" | "result" | "warning")
              editor_type: language, code, speed ("auto" or a number), optional file
              highlight: lines (array of 1-based line numbers)
              run: no extra fields (runs the current editor file). Use after a printable Python/JS snippet. Do not describe the output until you receive the run_result follow-up.
              ask_user: text
            - Prefer 16 to 48 events so the board can actually teach. Do not invent secrets. Do not call tools.
            """;

    private TeacherPrompt() {}

    static String userMessage(String topic) {
        return userMessage(topic, null);
    }

    static String userMessage(String topic, StudentProject project) {
        StringBuilder text = new StringBuilder();
        text.append("Teach me this:\n\n").append(topic == null ? "" : topic.strip()).append('\n');
        appendProject(text, project, topic);
        return text.toString();
    }

    static String followUpMessage(String topic, LessonSnapshot snapshot) {
        return followUpMessage(topic, snapshot, null);
    }

    static String followUpMessage(String topic, LessonSnapshot snapshot, StudentProject project) {
        StringBuilder text = new StringBuilder();
        text.append("The student asked to learn:\n").append(topic == null ? "" : topic.strip()).append("\n\n");
        if (snapshot != null && snapshot.hasQuestion()) {
            text.append("They interrupted with this question:\n")
                    .append(snapshot.question())
                    .append("\n\n");
        }
        if (snapshot != null && snapshot.lastEventId() != null && !snapshot.lastEventId().isBlank()) {
            text.append("Last event id: ").append(snapshot.lastEventId()).append('\n');
        }
        if (snapshot != null && !snapshot.spoken().isEmpty()) {
            text.append("Recent spoken text:\n");
            for (String line : snapshot.spoken()) {
                text.append("- ").append(line).append('\n');
            }
        }
        if (snapshot != null && !snapshot.board().isEmpty()) {
            text.append("Board:\n");
            for (var note : snapshot.board()) {
                text.append("- ").append(note.mode()).append(": ").append(note.content()).append('\n');
            }
        }
        if (project != null && project.present()) {
            appendProject(text, project, snapshot != null ? snapshot.question() : topic);
            appendChangedFiles(text, snapshot);
        } else if (snapshot != null && !snapshot.files().isEmpty()) {
            text.append("Current files:\n");
            for (var file : snapshot.files()) {
                text.append("### ").append(file.path()).append(" (").append(file.language()).append(")\n");
                text.append(file.content()).append("\n\n");
            }
        }
        text.append(
                """
                Answer the question in context. You may write on the board, type or edit code, and run a Python/JS snippet. Then continue the remaining lesson from where they left off, or replan if needed. Reply with a JSON array of TutorEvent objects.
                """);
        return text.toString();
    }

    static String reviewMessage(String topic, LessonSnapshot snapshot) {
        return reviewMessage(topic, snapshot, null);
    }

    static String reviewMessage(String topic, LessonSnapshot snapshot, StudentProject project) {
        StringBuilder text = new StringBuilder();
        text.append("The student asked to learn:\n").append(topic == null ? "" : topic.strip()).append("\n\n");
        text.append("They asked you to review their code");
        if (snapshot != null && snapshot.reason() != null && !snapshot.reason().isBlank()) {
            text.append(" (reason: ").append(snapshot.reason()).append(')');
        }
        text.append(".\n");
        if (snapshot != null && snapshot.lastEventId() != null && !snapshot.lastEventId().isBlank()) {
            text.append("Last event id: ").append(snapshot.lastEventId()).append('\n');
        }
        if (snapshot != null && snapshot.activePath() != null && !snapshot.activePath().isBlank()) {
            text.append("Active file: ").append(snapshot.activePath()).append('\n');
        }
        if (snapshot != null && snapshot.lastRun() != null) {
            var run = snapshot.lastRun();
            text.append("Last run (this is the only ground truth; do not invent output or plots):\n");
            if (run.summary() != null && !run.summary().isBlank()) {
                text.append(run.summary()).append('\n');
            } else {
                text.append("status=")
                        .append(run.status())
                        .append(" file=")
                        .append(run.path())
                        .append(" figures=")
                        .append(run.figureCount())
                        .append('\n');
                if (run.stdout() != null && !run.stdout().isBlank()) {
                    text.append("stdout:\n").append(run.stdout()).append('\n');
                }
                if (run.stderr() != null && !run.stderr().isBlank()) {
                    text.append("stderr:\n").append(run.stderr()).append('\n');
                }
            }
            text.append(
                    "Rules: never claim success unless status=ok. Never claim a visible plot unless figures>=1. If status is error or timeout, explain stderr and propose a fix. If figures>=1, the student already sees them in the terminal.\n");
        }
        if (snapshot != null && !snapshot.spoken().isEmpty()) {
            text.append("Recent spoken text:\n");
            for (String line : snapshot.spoken()) {
                text.append("- ").append(line).append('\n');
            }
        }
        if (snapshot != null && !snapshot.files().isEmpty()) {
            text.append("Files (student content vs tutor version):\n");
            for (var file : snapshot.files()) {
                text.append("### ").append(file.path()).append(" (").append(file.language()).append(")\n");
                if (file.tutorContent() != null && !file.tutorContent().isBlank()) {
                    text.append("Tutor version:\n").append(file.tutorContent()).append("\n\n");
                }
                text.append("Student version:\n").append(file.content()).append("\n\n");
                if (file.diff() != null && !file.diff().isBlank()) {
                    text.append("Diff vs tutor:\n").append(file.diff()).append("\n\n");
                }
            }
        }
        if (project != null && project.present()) {
            appendProject(text, project, snapshot != null ? snapshot.reason() : topic);
        }
        text.append(
                """
                Review like a teacher using the last run result if present. Hint first on errors. Then type the fix with editor_type, highlight the changed lines, and run again if the file is Python or JS. If the student is already correct, praise them briefly and skip the rewrite. After a run_result, describe only what lastRun reports, then continue the remaining lesson. Reply with a JSON array of TutorEvent objects.
                """);
        return text.toString();
    }

    private static void appendProject(StringBuilder text, StudentProject project, String query) {
        if (project == null || !project.present()) {
            return;
        }
        var index = project.index();
        text.append("\nThe student imported their project \"")
                .append(project.label())
                .append("\" (")
                .append(index == null ? project.files().size() : index.fileCount())
                .append(" files).\n");
        if (index != null && !index.languages().isEmpty()) {
            text.append("Languages: ").append(String.join(", ", index.languages())).append('\n');
        }
        if (index != null && !index.keyFiles().isEmpty()) {
            text.append("Key files: ").append(String.join(", ", index.keyFiles())).append('\n');
        }
        if (index != null && !index.tree().isEmpty()) {
            text.append("File tree:\n");
            int n = 0;
            for (String path : index.tree()) {
                text.append("- ").append(path).append('\n');
                if (++n >= 40) {
                    text.append("- …\n");
                    break;
                }
            }
        }
        if (index != null && !index.outlines().isEmpty()) {
            text.append("Outlines:\n");
            int n = 0;
            for (var outline : index.outlines()) {
                text.append("- ")
                        .append(outline.kind())
                        .append(' ')
                        .append(outline.name())
                        .append(" in ")
                        .append(outline.path())
                        .append('\n');
                if (++n >= 30) {
                    break;
                }
            }
        }
        text.append("Relevant snippets (teach from these; keep prompts small):\n");
        for (ImportedFile file : SnippetSelector.select(project, query)) {
            text.append("### ").append(file.path()).append(" (").append(file.language()).append(")\n");
            text.append(file.content()).append("\n\n");
        }
    }

    private static void appendChangedFiles(StringBuilder text, LessonSnapshot snapshot) {
        if (snapshot == null || snapshot.files().isEmpty()) {
            return;
        }
        text.append("Current editor files:\n");
        for (var file : snapshot.files()) {
            text.append("### ").append(file.path()).append(" (").append(file.language()).append(")\n");
            text.append(file.content()).append("\n\n");
        }
    }
}
