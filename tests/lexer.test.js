import test from "node:test";
import assert from "node:assert/strict";
import { tokenize, LexerError } from "../src/lexer.js";

test("recognizes keywords and identifiers", () => {
  const tokens = tokenize("fn main let value");
  assert.deepEqual(tokens.slice(0, 4).map(t => [t.type, t.value]), [
    ["KEYWORD", "fn"], ["IDENTIFIER", "main"],
    ["KEYWORD", "let"], ["IDENTIFIER", "value"]
  ]);
});

test("recognizes integers and decimal floats", () => {
  const tokens = tokenize("0 42 3.14");
  assert.deepEqual(tokens.slice(0, 3).map(t => [t.type, t.value]), [
    ["INTEGER", "0"], ["INTEGER", "42"], ["FLOAT", "3.14"]
  ]);
});

test("recognizes multi-character operators before single-character operators", () => {
  const tokens = tokenize("a == b -> c + (d)");
  assert.deepEqual(tokens.slice(0, 10).map(t => t.value),
    ["a", "==", "b", "->", "c", "+", "(", "d", ")", ""]);
});

test("decodes string and character escapes", () => {
  const tokens = tokenize('"hello\\nworld" \'x\'');
  assert.equal(tokens[0].value, "hello\nworld");
  assert.equal(tokens[1].type, "CHAR");
  assert.equal(tokens[1].value, "x");
});

test("skips line and nested block comments", () => {
  const tokens = tokenize("let a /* outer /* inner */ done */ = 1 // end\n");
  assert.deepEqual(tokens.slice(0, 4).map(t => t.value), ["let", "a", "=", "1"]);
});

test("tracks one-based line and column positions", () => {
  const tokens = tokenize("let a = 1\nprint(a)");
  const printToken = tokens.find(t => t.value === "print");
  assert.equal(printToken.line, 2);
  assert.equal(printToken.column, 1);
});

test("reports unexpected characters with source location", () => {
  assert.throws(() => tokenize("let x = @"), error => {
    assert.ok(error instanceof LexerError);
    assert.match(error.message, /Unexpected character/);
    assert.match(error.message, /1:9/);
    return true;
  });
});

test("reports unterminated comments and strings", () => {
  assert.throws(() => tokenize("/* never closed"), /Unterminated block comment/);
  assert.throws(() => tokenize('"never closed'), /Unterminated string literal/);
});

test("always appends an EOF token", () => {
  const tokens = tokenize("");
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].type, "EOF");
});
