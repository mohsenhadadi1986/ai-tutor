package com.aitutor.lesson;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Validates {@code board_write} draw/shape JSON. Numbers and short labels only — never raw SVG or HTML.
 */
public final class BoardDraw {

    static final int MAX_SHAPES = 24;
    static final int MAX_POINTS = 16;
    static final double MAX_COORD = 100;
    private static final Pattern HEX = Pattern.compile("^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$");
    private static final Set<String> TYPES = Set.of(
            "line", "arrow", "vector", "circle", "ellipse", "arc", "rect", "polygon", "polyline", "point", "text",
            "angle");
    private static final Set<String> PRESETS =
            Set.of("axes", "spring", "pendulum", "incline", "resistor", "battery", "capacitor");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private BoardDraw() {}

    public static String tryCanonicalize(JsonNode content) {
        try {
            if (content == null || content.isNull()) {
                return null;
            }
            if (content.isTextual()) {
                return canonicalize(content.asText());
            }
            if (content.isObject() || content.isArray()) {
                return canonicalize(content);
            }
            return null;
        } catch (RuntimeException ignored) {
            return null;
        }
    }

    public static String tryCanonicalize(String content) {
        try {
            return canonicalize(content);
        } catch (RuntimeException ignored) {
            return null;
        }
    }

    public static String canonicalize(String content) {
        JsonNode node = read(content);
        if (node == null) {
            throw new IllegalArgumentException("json");
        }
        return canonicalize(node);
    }

    public static String canonicalize(JsonNode node) {
        if (node == null || node.isNull()) {
            throw new IllegalArgumentException("json");
        }
        if (node.isArray()) {
            ObjectNode wrap = MAPPER.createObjectNode();
            wrap.set("shapes", node);
            node = wrap;
        }
        if (!node.isObject()) {
            throw new IllegalArgumentException("json");
        }
        ObjectNode out = MAPPER.createObjectNode();
        String title = clip(text(node, "title"), 48);
        if (!title.isEmpty()) {
            out.put("title", title);
        }
        ArrayNode shapes = out.putArray("shapes");
        String preset = text(node, "preset").toLowerCase(Locale.ROOT);
        if (PRESETS.contains(preset)) {
            for (ObjectNode item : presetShapes(preset)) {
                if (shapes.size() >= MAX_SHAPES) {
                    break;
                }
                shapes.add(item);
            }
        }
        JsonNode list = node.get("shapes");
        if (list != null && list.isArray()) {
            for (JsonNode raw : list) {
                if (shapes.size() >= MAX_SHAPES) {
                    break;
                }
                ObjectNode shape = shape(raw);
                if (shape != null) {
                    shapes.add(shape);
                }
            }
        }
        if (shapes.isEmpty()) {
            throw new IllegalArgumentException("shapes");
        }
        return out.toString();
    }

    static boolean looksLikeDraw(JsonNode node) {
        if (node == null || node.isNull()) {
            return false;
        }
        if (node.isArray()) {
            return true;
        }
        if (!node.isObject()) {
            return false;
        }
        return node.has("shapes") || node.has("preset");
    }

    private static ObjectNode shape(JsonNode item) {
        if (item == null || !item.isObject()) {
            return null;
        }
        String type = text(item, "type").toLowerCase(Locale.ROOT);
        if (type.equals("dashed")) {
            type = "line";
            ObjectNode copy = item.deepCopy();
            copy.put("type", "line");
            copy.put("dashed", true);
            item = copy;
        }
        if (type.equals("vector")) {
            type = "arrow";
        }
        if (!TYPES.contains(type)) {
            return null;
        }
        ObjectNode out = MAPPER.createObjectNode();
        out.put("type", type);
        out.put("color", color(text(item, "color")));
        if (item.path("dashed").asBoolean(false) || "dashed".equalsIgnoreCase(text(item, "style"))) {
            out.put("dashed", true);
        }
        String label = clip(sanitizeLabel(first(item, "label", "text")), 40);
        switch (type) {
            case "line", "arrow" -> {
                if (!putLine(out, item)) {
                    return null;
                }
            }
            case "circle" -> {
                double cx = coord(item, "cx", "x");
                double cy = coord(item, "cy", "y");
                double r = extent(item, "r", "radius", 6);
                if (!finite(cx, cy, r) || r < 0.5) {
                    return null;
                }
                out.put("cx", cx);
                out.put("cy", cy);
                out.put("r", r);
            }
            case "ellipse" -> {
                double cx = coord(item, "cx", "x");
                double cy = coord(item, "cy", "y");
                double rx = extent(item, "rx", "w", 8);
                double ry = extent(item, "ry", "h", 5);
                if (!finite(cx, cy, rx, ry) || rx < 0.5 || ry < 0.5) {
                    return null;
                }
                out.put("cx", cx);
                out.put("cy", cy);
                out.put("rx", rx);
                out.put("ry", ry);
            }
            case "arc", "angle" -> {
                double cx = coord(item, "cx", "x");
                double cy = coord(item, "cy", "y");
                double r = extent(item, "r", "radius", 10);
                double start = angle(item, "start", "from", 0);
                double end = angle(item, "end", "to", 90);
                if (!finite(cx, cy, r, start, end) || r < 0.5) {
                    return null;
                }
                out.put("cx", cx);
                out.put("cy", cy);
                out.put("r", r);
                out.put("start", start);
                out.put("end", end);
            }
            case "rect" -> {
                double x = coord(item, "x", "x1");
                double y = coord(item, "y", "y1");
                double w = extent(item, "w", "width", 12);
                double h = extent(item, "h", "height", 10);
                if (!finite(x, y, w, h) || w < 0.5 || h < 0.5) {
                    return null;
                }
                out.put("x", x);
                out.put("y", y);
                out.put("w", w);
                out.put("h", h);
            }
            case "polygon", "polyline" -> {
                ArrayNode pts = points(item.get("points"), type.equals("polygon") ? 3 : 2);
                if (pts == null) {
                    return null;
                }
                out.set("points", pts);
            }
            case "point" -> {
                double x = coord(item, "x", "cx");
                double y = coord(item, "y", "cy");
                if (!finite(x, y)) {
                    return null;
                }
                out.put("x", x);
                out.put("y", y);
            }
            case "text" -> {
                double x = coord(item, "x", "cx");
                double y = coord(item, "y", "cy");
                if (!finite(x, y) || label.isEmpty()) {
                    return null;
                }
                out.put("x", x);
                out.put("y", y);
            }
            default -> {
                return null;
            }
        }
        if (!label.isEmpty() && !"text".equals(type)) {
            out.put("label", label);
        }
        if ("text".equals(type)) {
            out.put("label", label);
        }
        return out;
    }

    private static boolean putLine(ObjectNode out, JsonNode item) {
        double x1 = coord(item, "x1", "x");
        double y1 = coord(item, "y1", "y");
        double x2 = coord(item, "x2", "x2");
        double y2 = coord(item, "y2", "y2");
        if (item.has("x2")) {
            x2 = number(item, "x2");
        }
        if (item.has("y2")) {
            y2 = number(item, "y2");
        }
        if (!finite(x1, y1, x2, y2)) {
            return false;
        }
        out.put("x1", clamp(x1));
        out.put("y1", clamp(y1));
        out.put("x2", clamp(x2));
        out.put("y2", clamp(y2));
        return true;
    }

    private static ArrayNode points(JsonNode node, int min) {
        if (node == null || !node.isArray()) {
            return null;
        }
        ArrayNode pts = MAPPER.createArrayNode();
        for (JsonNode pair : node) {
            if (pts.size() >= MAX_POINTS) {
                break;
            }
            double[] xy = xy(pair);
            if (xy == null) {
                continue;
            }
            ArrayNode row = pts.addArray();
            row.add(xy[0]);
            row.add(xy[1]);
        }
        return pts.size() < min ? null : pts;
    }

    private static List<ObjectNode> presetShapes(String preset) {
        return switch (preset) {
            case "axes" -> List.of(
                    line(12, 88, 92, 88, "ink", false, "x"),
                    line(12, 88, 12, 12, "ink", false, "y"));
            case "pendulum" -> List.of(
                    line(20, 12, 80, 12, "ink", false, ""),
                    line(50, 12, 62, 62, "ink", false, "ℓ"),
                    circle(62, 68, 6, "blue", "m"));
            case "spring" -> List.of(
                    polyline(
                            List.of(
                                    List.of(20.0, 40.0),
                                    List.of(28.0, 40.0),
                                    List.of(32.0, 28.0),
                                    List.of(40.0, 52.0),
                                    List.of(48.0, 28.0),
                                    List.of(56.0, 52.0),
                                    List.of(64.0, 28.0),
                                    List.of(68.0, 40.0),
                                    List.of(80.0, 40.0)),
                            "ink",
                            "k"));
            case "incline" -> List.of(
                    polyline(List.of(List.of(12.0, 80.0), List.of(88.0, 80.0), List.of(88.0, 28.0)), "ink", ""),
                    arrow(50, 40, 50, 68, "orange", "mg"));
            case "resistor" -> List.of(
                    polyline(
                            List.of(
                                    List.of(12.0, 50.0),
                                    List.of(24.0, 50.0),
                                    List.of(28.0, 38.0),
                                    List.of(36.0, 62.0),
                                    List.of(44.0, 38.0),
                                    List.of(52.0, 62.0),
                                    List.of(60.0, 38.0),
                                    List.of(64.0, 50.0),
                                    List.of(88.0, 50.0)),
                            "ink",
                            "R"));
            case "battery" -> List.of(
                    line(40, 30, 40, 70, "ink", false, "+"),
                    line(48, 38, 48, 62, "ink", false, "−"));
            case "capacitor" -> List.of(
                    line(20, 50, 42, 50, "ink", false, ""),
                    line(42, 28, 42, 72, "ink", false, ""),
                    line(50, 28, 50, 72, "ink", false, "C"),
                    line(50, 50, 80, 50, "ink", false, ""));
            default -> List.of();
        };
    }

    private static ObjectNode line(
            double x1, double y1, double x2, double y2, String color, boolean dashed, String label) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("type", "line");
        node.put("x1", x1);
        node.put("y1", y1);
        node.put("x2", x2);
        node.put("y2", y2);
        node.put("color", color(color));
        if (dashed) {
            node.put("dashed", true);
        }
        if (!label.isBlank()) {
            node.put("label", label);
        }
        return node;
    }

    private static ObjectNode arrow(double x1, double y1, double x2, double y2, String color, String label) {
        ObjectNode node = line(x1, y1, x2, y2, color, false, label);
        node.put("type", "arrow");
        return node;
    }

    private static ObjectNode circle(double cx, double cy, double r, String color, String label) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("type", "circle");
        node.put("cx", cx);
        node.put("cy", cy);
        node.put("r", r);
        node.put("color", color(color));
        if (!label.isBlank()) {
            node.put("label", label);
        }
        return node;
    }

    private static ObjectNode polyline(List<List<Double>> pts, String color, String label) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("type", "polyline");
        ArrayNode points = node.putArray("points");
        for (List<Double> pair : pts) {
            ArrayNode row = points.addArray();
            row.add(pair.get(0));
            row.add(pair.get(1));
        }
        node.put("color", color(color));
        if (!label.isBlank()) {
            node.put("label", label);
        }
        return node;
    }

    private static JsonNode read(String content) {
        if (content == null || content.isBlank()) {
            return null;
        }
        String trimmed = content.trim();
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
            return null;
        }
        try {
            return MAPPER.readTree(trimmed);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static double[] xy(JsonNode pair) {
        if (pair == null || !pair.isArray() || pair.size() < 2) {
            return null;
        }
        if (!pair.get(0).isNumber() || !pair.get(1).isNumber()) {
            return null;
        }
        double x = pair.get(0).asDouble();
        double y = pair.get(1).asDouble();
        if (!finite(x, y)) {
            return null;
        }
        return new double[] {clamp(x), clamp(y)};
    }

    private static String color(String raw) {
        String value = raw == null ? "" : raw.trim();
        if (HEX.matcher(value).matches()) {
            return value.toLowerCase(Locale.ROOT);
        }
        return switch (value.toLowerCase(Locale.ROOT)) {
            case "blue", "formula" -> "#1d4ed8";
            case "green", "result" -> "#15803d";
            case "purple", "definition" -> "#6d28d9";
            case "orange", "warning" -> "#c2410c";
            case "red" -> "#b91c1c";
            default -> "#243044";
        };
    }

    private static String sanitizeLabel(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replaceAll("[<>&\"']", "").replaceAll("\\s+", " ").trim();
    }

    private static String first(JsonNode node, String... fields) {
        for (String field : fields) {
            String value = text(node, field);
            if (!value.isEmpty()) {
                return value;
            }
        }
        return "";
    }

    private static String text(JsonNode node, String field) {
        if (node == null || field == null) {
            return "";
        }
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return "";
        }
        return value.asText("").trim();
    }

    private static double coord(JsonNode node, String a, String b) {
        Double value = optionalNumber(node, a);
        if (value == null) {
            value = optionalNumber(node, b);
        }
        return value == null ? Double.NaN : clamp(value);
    }

    private static double extent(JsonNode node, String a, String b, double fallback) {
        Double value = optionalNumber(node, a);
        if (value == null) {
            value = optionalNumber(node, b);
        }
        if (value == null || !Double.isFinite(value) || value <= 0) {
            return fallback;
        }
        return Math.min(MAX_COORD, value);
    }

    private static double angle(JsonNode node, String a, String b, double fallback) {
        Double value = optionalNumber(node, a);
        if (value == null) {
            value = optionalNumber(node, b);
        }
        if (value == null || !Double.isFinite(value)) {
            return fallback;
        }
        return value;
    }

    private static double number(JsonNode node, String field) {
        Double value = optionalNumber(node, field);
        return value == null ? Double.NaN : value;
    }

    private static Double optionalNumber(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isNumber()) {
            return value.asDouble();
        }
        try {
            return Double.parseDouble(value.asText("").trim());
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private static boolean finite(double... values) {
        for (double value : values) {
            if (!Double.isFinite(value)) {
                return false;
            }
        }
        return true;
    }

    private static double clamp(double value) {
        if (!Double.isFinite(value)) {
            return 0;
        }
        return Math.max(0, Math.min(MAX_COORD, value));
    }

    private static String clip(String value, int max) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }
}
