package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class BoardDrawTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void canonicalizesPrimitivesAndDropsRawSvg() throws Exception {
        String json =
                "{\"title\":\"Force\",\"shapes\":["
                        + "{\"type\":\"arrow\",\"x1\":10,\"y1\":50,\"x2\":80,\"y2\":50,\"color\":\"orange\",\"label\":\"F\"},"
                        + "{\"type\":\"circle\",\"cx\":20,\"cy\":50,\"r\":6},"
                        + "{\"type\":\"text\",\"x\":50,\"y\":20,\"label\":\"<script>\"}]}";
        String out = BoardDraw.canonicalize(json);
        JsonNode node = mapper.readTree(out);
        assertTrue(node.path("shapes").size() >= 2);
        assertTrue(out.contains("\"type\":\"arrow\""));
        assertTrue(out.contains("#c2410c"));
        assertTrue(!out.contains("<script>"));
    }

    @Test
    void expandsAPreset() throws Exception {
        String out = BoardDraw.tryCanonicalize("{\"preset\":\"pendulum\"}");
        assertNotNull(out);
        JsonNode node = mapper.readTree(out);
        assertTrue(node.path("shapes").size() >= 2);
        assertTrue(out.contains("circle") || out.contains("line"));
    }

    @Test
    void rejectsEmptyHostileAndOversizedDrawings() {
        assertNull(BoardDraw.tryCanonicalize("{\"shapes\":[]}"));
        assertNull(BoardDraw.tryCanonicalize("<svg></svg>"));
        StringBuilder many = new StringBuilder("{\"shapes\":[");
        for (int i = 0; i < 30; i++) {
            if (i > 0) {
                many.append(',');
            }
            many.append("{\"type\":\"point\",\"x\":1,\"y\":1}");
        }
        many.append("]}");
        String out = BoardDraw.tryCanonicalize(many.toString());
        assertNotNull(out);
        assertTrue(out.split("\"type\":\"point\"", -1).length - 1 <= BoardDraw.MAX_SHAPES);
    }
}
