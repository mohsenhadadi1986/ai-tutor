package com.aitutor.lesson;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/** Validates and canonicalizes {@code board_write} plot JSON. */
public final class BoardPlot {

    static final int MAX_SERIES = 6;
    static final int MAX_POINTS = 80;
    static final int SAMPLE_COUNT = 120;
    static final double MAX_ABS = 10_000;
    private static final Pattern HEX = Pattern.compile("^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$");
    private static final List<String> PALETTE = List.of("#1d4ed8", "#15803d", "#6d28d9", "#c2410c", "#243044", "#b91c1c");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private BoardPlot() {}

    public static String canonicalize(JsonNode node) {
        ObjectNode plot = MAPPER.createObjectNode();
        plot.put("title", clip(text(node, "title"), 48));
        plot.put("xLabel", clip(first(node, "xLabel", "xlabel", "x"), 24));
        plot.put("yLabel", clip(first(node, "yLabel", "ylabel", "y"), 24));
        double xMin = number(node, "xMin", "xmin", -5);
        double xMax = number(node, "xMax", "xmax", 5);
        if (!Double.isFinite(xMin) || !Double.isFinite(xMax) || xMax <= xMin) {
            throw new IllegalArgumentException("range");
        }
        if (Math.abs(xMin) > MAX_ABS || Math.abs(xMax) > MAX_ABS || xMax - xMin > MAX_ABS) {
            throw new IllegalArgumentException("range");
        }
        plot.put("xMin", xMin);
        plot.put("xMax", xMax);
        Double yMin = optionalNumber(node, "yMin", "ymin");
        Double yMax = optionalNumber(node, "yMax", "ymax");
        if (yMin != null && yMax != null) {
            if (!Double.isFinite(yMin) || !Double.isFinite(yMax) || yMax <= yMin) {
                throw new IllegalArgumentException("yrange");
            }
            plot.put("yMin", yMin);
            plot.put("yMax", yMax);
        }
        ArrayNode seriesOut = plot.putArray("series");
        JsonNode seriesNode = node.get("series");
        if (seriesNode == null || !seriesNode.isArray() || seriesNode.isEmpty()) {
            String expr = first(node, "expr", "fn", "function");
            if (expr.isEmpty()) {
                throw new IllegalArgumentException("series");
            }
            seriesOut.add(series(MAPPER.createObjectNode().put("expr", expr), 0, xMin, xMax));
        } else {
            if (seriesNode.size() > MAX_SERIES) {
                throw new IllegalArgumentException("series");
            }
            int i = 0;
            for (JsonNode item : seriesNode) {
                seriesOut.add(series(item, i++, xMin, xMax));
            }
        }
        if (seriesOut.isEmpty()) {
            throw new IllegalArgumentException("series");
        }
        return plot.toString();
    }

    public static String canonicalize(String content) {
        JsonNode node = read(content);
        if (node == null) {
            throw new IllegalArgumentException("json");
        }
        if (node.isTextual()) {
            ObjectNode wrap = MAPPER.createObjectNode();
            wrap.put("expr", node.asText());
            node = wrap;
        }
        if (!node.isObject()) {
            throw new IllegalArgumentException("json");
        }
        if (!node.has("series") && !node.has("expr") && looksLikeExpr(content)) {
            ObjectNode wrap = MAPPER.createObjectNode();
            wrap.put("expr", content.trim());
            node = wrap;
        }
        return canonicalize(node);
    }

    public static String tryCanonicalize(String content) {
        try {
            return canonicalize(content);
        } catch (RuntimeException ignored) {
            return null;
        }
    }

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

    private static ObjectNode series(JsonNode item, int index, double xMin, double xMax) {
        if (item == null || !item.isObject()) {
            throw new IllegalArgumentException("series");
        }
        ObjectNode out = MAPPER.createObjectNode();
        String label = clip(text(item, "label"), 32);
        if (!label.isEmpty()) {
            out.put("label", label);
        }
        String style = text(item, "style").toLowerCase(Locale.ROOT);
        if (!style.equals("hline") && !style.equals("points") && !style.equals("line")) {
            if (item.has("y") && !item.has("expr") && !item.has("points")) {
                style = "hline";
            } else if (item.has("points") && !item.has("expr")) {
                style = "line";
            } else {
                style = "line";
            }
        }
        out.put("style", style);
        out.put("color", color(text(item, "color"), index));
        if ("hline".equals(style)) {
            double y = number(item, "y", "value", Double.NaN);
            if (!Double.isFinite(y) || Math.abs(y) > MAX_ABS) {
                throw new IllegalArgumentException("hline");
            }
            out.put("y", y);
            return out;
        }
        if (item.has("points") && item.get("points").isArray()) {
            ArrayNode pts = out.putArray("points");
            int n = 0;
            for (JsonNode pair : item.get("points")) {
                if (n >= MAX_POINTS) {
                    break;
                }
                double[] xy = xy(pair);
                if (xy == null) {
                    continue;
                }
                ArrayNode row = pts.addArray();
                row.add(xy[0]);
                row.add(xy[1]);
                n++;
            }
            if (pts.size() < 2) {
                throw new IllegalArgumentException("points");
            }
            return out;
        }
        String expr = first(item, "expr", "fn", "function");
        SafeExpr.parse(expr);
        int finite = 0;
        double step = (xMax - xMin) / (SAMPLE_COUNT - 1);
        for (int i = 0; i < SAMPLE_COUNT; i++) {
            double x = xMin + step * i;
            double y = SafeExpr.eval(expr, x);
            if (Double.isFinite(y) && Math.abs(y) <= MAX_ABS * 10) {
                finite++;
            }
        }
        if (finite < 3) {
            throw new IllegalArgumentException("samples");
        }
        out.put("expr", expr);
        return out;
    }

    private static JsonNode read(String content) {
        if (content == null || content.isBlank()) {
            return null;
        }
        String trimmed = content.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try {
                return MAPPER.readTree(trimmed);
            } catch (Exception ignored) {
                return null;
            }
        }
        if (looksLikeExpr(trimmed)) {
            return MAPPER.getNodeFactory().textNode(trimmed);
        }
        return null;
    }

    private static boolean looksLikeExpr(String text) {
        if (text == null || text.length() > SafeExpr.MAX_LENGTH) {
            return false;
        }
        try {
            SafeExpr.parse(text);
            return true;
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private static double[] xy(JsonNode pair) {
        if (pair == null) {
            return null;
        }
        if (pair.isArray() && pair.size() >= 2 && pair.get(0).isNumber() && pair.get(1).isNumber()) {
            double x = pair.get(0).asDouble();
            double y = pair.get(1).asDouble();
            if (Double.isFinite(x) && Double.isFinite(y) && Math.abs(x) <= MAX_ABS && Math.abs(y) <= MAX_ABS) {
                return new double[] {x, y};
            }
        }
        return null;
    }

    private static String color(String raw, int index) {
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
            case "ink", "black" -> "#243044";
            default -> PALETTE.get(index % PALETTE.size());
        };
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

    private static double number(JsonNode node, String a, String b, double fallback) {
        Double value = optionalNumber(node, a, b);
        return value == null ? fallback : value;
    }

    private static Double optionalNumber(JsonNode node, String... fields) {
        for (String field : fields) {
            JsonNode value = node.get(field);
            if (value == null || value.isNull()) {
                continue;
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
        return null;
    }

    private static String clip(String value, int max) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }
}
