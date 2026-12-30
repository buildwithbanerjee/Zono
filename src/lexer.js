/**
 * Zono lexer, development milestone 0.1.0-dev.1.
 * Converts source text into tokens with source locations.
 */

export const KEYWORDS = new Set([
  "fn", "let", "var", "if", "else", "while", "for", "in",
  "return", "true", "false", "class", "struct", "trait", "enum",
  "match", "import", "export", "break", "continue", "and", "or", "not"
]);

const TWO_CHAR = new Set([
  "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=",
  "*=", "/=", "++", "--", "::", ".."
]);
const ONE_CHAR = new Set([
  "(", ")", "{", "}", "[", "]", ",", ".", ":", ";",
  "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|"
]);

export class LexerError extends Error {
  constructor(message, location) {
    super(message + " at " + location.line + ":" + location.column);
    this.name = "LexerError";
    this.location = location;
  }
}

export function tokenize(source) {
  if (typeof source !== "string") throw new TypeError("Zono source must be a string");

  const tokens = [];
  let index = 0;
  let line = 1;
  let column = 1;
  const location = () => ({ offset: index, line, column });
  const peek = (n = 0) => source[index + n] ?? "";
  const advance = () => {
    const ch = source[index++];
    if (ch === "\n") { line++; column = 1; }
    else column++;
    return ch;
  };
  const emit = (type, value, start) => tokens.push({
    type, value, line: start.line, column: start.column, offset: start.offset
  });
  const digit = ch => ch >= "0" && ch <= "9";
  const alpha = ch =>
    (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
  const alphaNumeric = ch => alpha(ch) || digit(ch);

  while (index < source.length) {
    const ch = peek();

    if (ch === " " || ch === "\r" || ch === "\t" || ch === "\n") {
      advance();
      continue;
    }

    if (ch === "/" && peek(1) === "/") {
      while (index < source.length && peek() !== "\n") advance();
      continue;
    }

    if (ch === "/" && peek(1) === "*") {
      const start = location();
      advance(); advance();
      let depth = 1;
      while (index < source.length && depth > 0) {
        if (peek() === "/" && peek(1) === "*") {
          advance(); advance(); depth++;
        } else if (peek() === "*" && peek(1) === "/") {
          advance(); advance(); depth--;
        } else advance();
      }
      if (depth !== 0) throw new LexerError("Unterminated block comment", start);
      continue;
    }

    const start = location();

    if (alpha(ch)) {
      let value = "";
      while (alphaNumeric(peek())) value += advance();
      emit(KEYWORDS.has(value) ? "KEYWORD" : "IDENTIFIER", value, start);
      continue;
    }

    if (digit(ch)) {
      let value = "";
      while (digit(peek())) value += advance();
      let type = "INTEGER";
      if (peek() === "." && digit(peek(1))) {
        value += advance();
        while (digit(peek())) value += advance();
        type = "FLOAT";
      }
      emit(type, value, start);
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = advance();
      let value = "";
      let closed = false;
      while (index < source.length) {
        const current = advance();
        if (current === quote) { closed = true; break; }
        if (current === "\n") throw new LexerError("Unterminated string literal", start);
        if (current === "\\") {
          if (index >= source.length) break;
          const escaped = advance();
          const escapes = {
            n: "\n", r: "\r", t: "\t", "0": "\0",
            '"': '"', "'": "'", "\\": "\\"
          };
          if (!Object.hasOwn(escapes, escaped)) {
            throw new LexerError("Invalid escape sequence: \\" + escaped, start);
          }
          value += escapes[escaped];
        } else value += current;
      }
      if (!closed) throw new LexerError("Unterminated string literal", start);
      if (quote === "'" && [...value].length !== 1) {
        throw new LexerError("Character literal must contain exactly one character", start);
      }
      emit(quote === "'" ? "CHAR" : "STRING", value, start);
      continue;
    }

    const pair = ch + peek(1);
    if (TWO_CHAR.has(pair)) {
      advance(); advance();
      emit("OPERATOR", pair, start);
      continue;
    }

    if (ONE_CHAR.has(ch)) {
      advance();
      const type = "()+-*/%=<>!&|".includes(ch) ? "OPERATOR" : "PUNCTUATION";
      emit(type, ch, start);
      continue;
    }

    throw new LexerError("Unexpected character " + JSON.stringify(ch), start);
  }

  tokens.push({ type: "EOF", value: "", line, column, offset: index });
  return tokens;
}
