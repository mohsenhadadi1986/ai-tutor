package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class BoardPlotTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void canonicalizesAMultiSeriesWell() throws Exception {
        String json =
                "{\"title\":\"Infinite well\",\"xMin\":0,\"xMax\":1,\"series\":["
                        + "{\"label\":\"n=1\",\"expr\":\"sqrt(2)*sin(pi*x)\",\"color\":\"blue\"},"
                        + "{\"label\":\"V\",\"points\":[[0,3],[0,0],[1,0],[1,3]]},"
                        + "{\"label\":\"E1\",\"y\":1.5,\"style\":\"hline\"}]}";
        String out = BoardPlot.canonicalize(json);
        assertTrue(out.contains("\"expr\":\"sqrt(2)*sin(pi*x)\""));
        assertTrue(out.contains("\"style\":\"hline\""));
        assertTrue(out.contains("#1d4ed8"));
        mapper.readTree(out);
    }

    @Test
    void wrapsABareExpression() {
        String out = BoardPlot.tryCanonicalize("sin(x)");
        assertNotNull(out);
        assertTrue(out.contains("sin(x)"));
    }

    @Test
    void rejectsUnknownFunctionsAndHugeRanges() {
        assertNull(BoardPlot.tryCanonicalize("{\"xMin\":0,\"xMax\":1,\"series\":[{\"expr\":\"eval(x)\"}]}"));
        assertNull(BoardPlot.tryCanonicalize("{\"xMin\":0,\"xMax\":1e9,\"series\":[{\"expr\":\"x\"}]}"));
        assertNull(BoardPlot.tryCanonicalize("{\"xMin\":0,\"xMax\":1,\"series\":["
                + "{\"expr\":\"x\"},{\"expr\":\"x\"},{\"expr\":\"x\"},{\"expr\":\"x\"},"
                + "{\"expr\":\"x\"},{\"expr\":\"x\"},{\"expr\":\"x\"}]}"));
    }
}
