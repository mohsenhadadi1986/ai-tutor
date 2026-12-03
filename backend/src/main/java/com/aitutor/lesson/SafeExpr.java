package com.aitutor.lesson;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Tiny whitelist math parser. Variable {@code x} only. Never eval / script.
 */
public final class SafeExpr {

    private static final Set<String> FUNCTIONS = Set.of(
            "sin",
            "cos",
            "tan",
            "asin",
            "acos",
            "atan",
            "sinh",
            "cosh",
            "tanh",
            "exp",
            "log",
            "ln",
            "sqrt",
            "abs",
            "min",
            "max",
            "floor",
            "ceil",
            "round",
            "pow",
            "hypot");
    private static final Map<String, Double> CONSTANTS = Map.of("pi", Math.PI, "e", Math.E);
    static final int MAX_LENGTH = 160;
    static final int MAX_DEPTH = 16;

    private final String source;
    private int at;

    private SafeExpr(String source) {
        this.source = source;
    }

    public static Expr parse(String source) {
        if (source == null || source.isBlank() || source.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("bad expression");
        }
        SafeExpr parser = new SafeExpr(source.strip());
        Expr expr = parser.parseExpr(0);
        parser.skip();
        if (parser.at != parser.source.length()) {
            throw new IllegalArgumentException("trailing input");
        }
        return expr;
    }

    public static double eval(String source, double x) {
        return parse(source).eval(x);
    }

    private Expr parseExpr(int depth) {
        Expr left = parseMul(depth);
        while (true) {
            skip();
            if (match('+')) {
                left = new Binary('+', left, parseMul(depth));
            } else if (match('-')) {
                left = new Binary('-', left, parseMul(depth));
            } else {
                return left;
            }
        }
    }

    private Expr parseMul(int depth) {
        Expr left = parseUnary(depth);
        while (true) {
            skip();
            if (match('*')) {
                left = new Binary('*', left, parseUnary(depth));
            } else if (match('/')) {
                left = new Binary('/', left, parseUnary(depth));
            } else if (startsImplicit()) {
                left = new Binary('*', left, parseUnary(depth));
            } else {
                return left;
            }
        }
    }

    private Expr parseUnary(int depth) {
        skip();
        if (match('+')) {
            return parseUnary(depth);
        }
        if (match('-')) {
            return new Unary('-', parseUnary(depth));
        }
        return parsePow(depth);
    }

    private Expr parsePow(int depth) {
        Expr base = parsePrimary(depth);
        skip();
        if (match('^')) {
            return new Binary('^', base, parseUnary(depth));
        }
        return base;
    }

    private Expr parsePrimary(int depth) {
        if (depth > MAX_DEPTH) {
            throw new IllegalArgumentException("too deep");
        }
        skip();
        if (match('(')) {
            Expr inner = parseExpr(depth + 1);
            skip();
            if (!match(')')) {
                throw new IllegalArgumentException("missing )");
            }
            return inner;
        }
        if (at < source.length() && (Character.isDigit(source.charAt(at)) || source.charAt(at) == '.')) {
            return new Literal(readNumber());
        }
        if (at < source.length() && Character.isLetter(source.charAt(at))) {
            String name = readIdent();
            skip();
            if (match('(')) {
                if (!FUNCTIONS.contains(name)) {
                    throw new IllegalArgumentException("function");
                }
                Expr a = parseExpr(depth + 1);
                skip();
                if (match(',')) {
                    Expr b = parseExpr(depth + 1);
                    skip();
                    if (!match(')')) {
                        throw new IllegalArgumentException("missing )");
                    }
                    return new Call(name, a, b);
                }
                if (!match(')')) {
                    throw new IllegalArgumentException("missing )");
                }
                return new Call(name, a, null);
            }
            if ("x".equals(name)) {
                return new Var();
            }
            Double constant = CONSTANTS.get(name);
            if (constant != null) {
                return new Literal(constant);
            }
            throw new IllegalArgumentException("ident");
        }
        throw new IllegalArgumentException("token");
    }

    private boolean startsImplicit() {
        if (at >= source.length()) {
            return false;
        }
        char c = source.charAt(at);
        return c == '(' || Character.isLetter(c) || Character.isDigit(c) || c == '.';
    }

    private void skip() {
        while (at < source.length() && Character.isWhitespace(source.charAt(at))) {
            at++;
        }
    }

    private boolean match(char c) {
        if (at < source.length() && source.charAt(at) == c) {
            at++;
            return true;
        }
        return false;
    }

    private String readIdent() {
        int start = at;
        while (at < source.length() && Character.isLetter(source.charAt(at))) {
            at++;
        }
        return source.substring(start, at).toLowerCase(Locale.ROOT);
    }

    private double readNumber() {
        int start = at;
        while (at < source.length() && (Character.isDigit(source.charAt(at)) || source.charAt(at) == '.')) {
            at++;
        }
        return Double.parseDouble(source.substring(start, at));
    }

    public sealed interface Expr permits Literal, Var, Unary, Binary, Call {
        double eval(double x);
    }

    public record Literal(double value) implements Expr {
        @Override
        public double eval(double x) {
            return value;
        }
    }

    public record Var() implements Expr {
        @Override
        public double eval(double x) {
            return x;
        }
    }

    public record Unary(char op, Expr inner) implements Expr {
        @Override
        public double eval(double x) {
            double v = inner.eval(x);
            return op == '-' ? -v : v;
        }
    }

    public record Binary(char op, Expr left, Expr right) implements Expr {
        @Override
        public double eval(double x) {
            double a = left.eval(x);
            double b = right.eval(x);
            return switch (op) {
                case '+' -> a + b;
                case '-' -> a - b;
                case '*' -> a * b;
                case '/' -> b == 0 ? Double.NaN : a / b;
                case '^' -> Math.pow(a, b);
                default -> Double.NaN;
            };
        }
    }

    public record Call(String name, Expr a, Expr b) implements Expr {
        @Override
        public double eval(double x) {
            double u = a.eval(x);
            double v = b == null ? Double.NaN : b.eval(x);
            return switch (name) {
                case "sin" -> Math.sin(u);
                case "cos" -> Math.cos(u);
                case "tan" -> Math.tan(u);
                case "asin" -> Math.asin(u);
                case "acos" -> Math.acos(u);
                case "atan" -> Math.atan(u);
                case "sinh" -> Math.sinh(u);
                case "cosh" -> Math.cosh(u);
                case "tanh" -> Math.tanh(u);
                case "exp" -> Math.exp(u);
                case "log", "ln" -> u <= 0 ? Double.NaN : Math.log(u);
                case "sqrt" -> u < 0 ? Double.NaN : Math.sqrt(u);
                case "abs" -> Math.abs(u);
                case "floor" -> Math.floor(u);
                case "ceil" -> Math.ceil(u);
                case "round" -> Math.rint(u);
                case "min" -> Math.min(u, v);
                case "max" -> Math.max(u, v);
                case "pow" -> Math.pow(u, v);
                case "hypot" -> Math.hypot(u, v);
                default -> Double.NaN;
            };
        }
    }
}
