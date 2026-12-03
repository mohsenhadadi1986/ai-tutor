package com.aitutor.lesson;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class SafeExprTest {

    @Test
    void evaluatesWavefunctionsAndImplicitMultiplication() {
        assertEquals(0.0, SafeExpr.eval("sin(0)", 0), 1e-9);
        assertEquals(0.0, SafeExpr.eval("sqrt(2)*sin(pi*x)", 0), 1e-9);
        assertEquals(0.0, SafeExpr.eval("sqrt(2)*sin(pi*x)", 1), 1e-9);
        assertTrue(SafeExpr.eval("sqrt(2)*sin(pi*x)", 0.5) > 1.4);
        assertEquals(1.0, SafeExpr.eval("exp(-x^2)", 0), 1e-9);
        assertEquals(6.0, SafeExpr.eval("2x", 3), 1e-9);
    }

    @Test
    void rejectsUnknownNamesAndScriptyInput() {
        assertThrows(IllegalArgumentException.class, () -> SafeExpr.parse("eval(1)"));
        assertThrows(IllegalArgumentException.class, () -> SafeExpr.parse("y+1"));
        assertThrows(IllegalArgumentException.class, () -> SafeExpr.parse("sin(x);alert(1)"));
        assertThrows(IllegalArgumentException.class, () -> SafeExpr.parse("constructor"));
    }
}
