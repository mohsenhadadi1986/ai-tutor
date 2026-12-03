const FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'log',
  'ln',
  'sqrt',
  'abs',
  'min',
  'max',
  'floor',
  'ceil',
  'round',
  'pow',
  'hypot',
]);

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export const SAFE_EXPR_MAX_LENGTH = 160;
const MAX_DEPTH = 16;

export type SafeNode =
  | { kind: 'num'; value: number }
  | { kind: 'var' }
  | { kind: 'unary'; op: '-'; inner: SafeNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: SafeNode; right: SafeNode }
  | { kind: 'call'; name: string; a: SafeNode; b?: SafeNode };

export function parseSafeExpr(source: string): SafeNode {
  const text = (source ?? '').trim();
  if (!text || text.length > SAFE_EXPR_MAX_LENGTH) {
    throw new Error('bad expression');
  }
  const parser = new Parser(text);
  const expr = parser.parseExpr(0);
  parser.skip();
  if (parser.at !== text.length) {
    throw new Error('trailing input');
  }
  return expr;
}

export function evalSafeExpr(source: string, x: number): number {
  return evalNode(parseSafeExpr(source), x);
}

export function evalNode(node: SafeNode, x: number): number {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var':
      return x;
    case 'unary':
      return -evalNode(node.inner, x);
    case 'binary': {
      const a = evalNode(node.left, x);
      const b = evalNode(node.right, x);
      switch (node.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return b === 0 ? Number.NaN : a / b;
        case '^':
          return a ** b;
        default:
          return Number.NaN;
      }
    }
    case 'call': {
      const u = evalNode(node.a, x);
      const v = node.b ? evalNode(node.b, x) : Number.NaN;
      switch (node.name) {
        case 'sin':
          return Math.sin(u);
        case 'cos':
          return Math.cos(u);
        case 'tan':
          return Math.tan(u);
        case 'asin':
          return Math.asin(u);
        case 'acos':
          return Math.acos(u);
        case 'atan':
          return Math.atan(u);
        case 'sinh':
          return Math.sinh(u);
        case 'cosh':
          return Math.cosh(u);
        case 'tanh':
          return Math.tanh(u);
        case 'exp':
          return Math.exp(u);
        case 'log':
        case 'ln':
          return u <= 0 ? Number.NaN : Math.log(u);
        case 'sqrt':
          return u < 0 ? Number.NaN : Math.sqrt(u);
        case 'abs':
          return Math.abs(u);
        case 'floor':
          return Math.floor(u);
        case 'ceil':
          return Math.ceil(u);
        case 'round':
          return Math.round(u);
        case 'min':
          return Math.min(u, v);
        case 'max':
          return Math.max(u, v);
        case 'pow':
          return u ** v;
        case 'hypot':
          return Math.hypot(u, v);
        default:
          return Number.NaN;
      }
    }
  }
}

class Parser {
  readonly source: string;
  at = 0;

  constructor(source: string) {
    this.source = source;
  }

  parseExpr(depth: number): SafeNode {
    let left = this.parseMul(depth);
    while (true) {
      this.skip();
      if (this.match('+')) {
        left = { kind: 'binary', op: '+', left, right: this.parseMul(depth) };
      } else if (this.match('-')) {
        left = { kind: 'binary', op: '-', left, right: this.parseMul(depth) };
      } else {
        return left;
      }
    }
  }

  parseMul(depth: number): SafeNode {
    let left = this.parseUnary(depth);
    while (true) {
      this.skip();
      if (this.match('*')) {
        left = { kind: 'binary', op: '*', left, right: this.parseUnary(depth) };
      } else if (this.match('/')) {
        left = { kind: 'binary', op: '/', left, right: this.parseUnary(depth) };
      } else if (this.startsImplicit()) {
        left = { kind: 'binary', op: '*', left, right: this.parseUnary(depth) };
      } else {
        return left;
      }
    }
  }

  parseUnary(depth: number): SafeNode {
    this.skip();
    if (this.match('+')) {
      return this.parseUnary(depth);
    }
    if (this.match('-')) {
      return { kind: 'unary', op: '-', inner: this.parseUnary(depth) };
    }
    return this.parsePow(depth);
  }

  parsePow(depth: number): SafeNode {
    const base = this.parsePrimary(depth);
    this.skip();
    if (this.match('^')) {
      return { kind: 'binary', op: '^', left: base, right: this.parseUnary(depth) };
    }
    return base;
  }

  parsePrimary(depth: number): SafeNode {
    if (depth > MAX_DEPTH) {
      throw new Error('too deep');
    }
    this.skip();
    if (this.match('(')) {
      const inner = this.parseExpr(depth + 1);
      this.skip();
      if (!this.match(')')) {
        throw new Error('missing )');
      }
      return inner;
    }
    const ch = this.source[this.at];
    if (ch && (isDigit(ch) || ch === '.')) {
      return { kind: 'num', value: this.readNumber() };
    }
    if (ch && isLetter(ch)) {
      const name = this.readIdent();
      this.skip();
      if (this.match('(')) {
        if (!FUNCTIONS.has(name)) {
          throw new Error('function');
        }
        const a = this.parseExpr(depth + 1);
        this.skip();
        if (this.match(',')) {
          const b = this.parseExpr(depth + 1);
          this.skip();
          if (!this.match(')')) {
            throw new Error('missing )');
          }
          return { kind: 'call', name, a, b };
        }
        if (!this.match(')')) {
          throw new Error('missing )');
        }
        return { kind: 'call', name, a };
      }
      if (name === 'x') {
        return { kind: 'var' };
      }
      if (Object.hasOwn(CONSTANTS, name)) {
        return { kind: 'num', value: CONSTANTS[name] };
      }
      throw new Error('ident');
    }
    throw new Error('token');
  }

  startsImplicit(): boolean {
    const ch = this.source[this.at];
    return ch === '(' || (!!ch && (isLetter(ch) || isDigit(ch) || ch === '.'));
  }

  skip(): void {
    while (this.at < this.source.length && this.source[this.at] === ' ') {
      this.at++;
    }
    while (this.at < this.source.length && /\s/.test(this.source[this.at])) {
      this.at++;
    }
  }

  match(c: string): boolean {
    if (this.source[this.at] === c) {
      this.at++;
      return true;
    }
    return false;
  }

  readIdent(): string {
    const start = this.at;
    while (this.at < this.source.length && isLetter(this.source[this.at])) {
      this.at++;
    }
    return this.source.slice(start, this.at).toLowerCase();
  }

  readNumber(): number {
    const start = this.at;
    while (this.at < this.source.length && (isDigit(this.source[this.at]) || this.source[this.at] === '.')) {
      this.at++;
    }
    return Number(this.source.slice(start, this.at));
  }
}

function isLetter(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}
