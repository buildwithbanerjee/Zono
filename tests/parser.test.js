import test from "node:test";
import assert from "node:assert/strict";
import { parse, ParserError } from "../src/parser.js";

test("parses a function with typed parameters and return type", () => {
  const ast = parse("fn add(a: Int, b: Int) -> Int { return a + b }");
  const fn = ast.body[0];
  assert.equal(fn.type, "FunctionDeclaration");
  assert.equal(fn.name, "add");
  assert.deepEqual(fn.params.map(param => param.name), ["a", "b"]);
  assert.equal(fn.returnType.name, "Int");
  assert.equal(fn.body.body[0].type, "ReturnStatement");
});

test("parses immutable and mutable variable declarations", () => {
  const ast = parse("fn main() { let total: Int = 4\nvar count = 2 }");
  const [first, second] = ast.body[0].body.body;
  assert.equal(first.mutable, false);
  assert.equal(first.annotation.name, "Int");
  assert.equal(first.initializer.value, 4);
  assert.equal(second.mutable, true);
  assert.equal(second.initializer.value, 2);
});

test("parses operator precedence and grouping", () => {
  const ast = parse("let result = 1 + 2 * (3 - 4)");
  const expression = ast.body[0].initializer;
  assert.equal(expression.operator, "+");
  assert.equal(expression.right.operator, "*");
  assert.equal(expression.right.right.type, "GroupingExpression");
});

test("parses calls, member access, indexing and list literals", () => {
  const ast = parse("let first = items.map(transform)[0]");
  const expr = ast.body[0].initializer;
  assert.equal(expr.type, "IndexExpression");
  assert.equal(expr.object.type, "CallExpression");
  assert.equal(expr.object.callee.type, "MemberExpression");

  const list = parse("let values = [1, 2, 3]").body[0].initializer;
  assert.equal(list.type, "ListExpression");
  assert.equal(list.elements.length, 3);
});

test("parses if/else and while blocks", () => {
  const ast = parse("fn main() { while ready { if count > 0 { count -= 1 } else { break } } }");
  const loop = ast.body[0].body.body[0];
  assert.equal(loop.type, "WhileStatement");
  assert.equal(loop.body.body[0].type, "IfStatement");
  assert.equal(loop.body.body[0].alternate.body[0].type, "BreakStatement");
});

test("parses assignment as right-associative", () => {
  const ast = parse("let ignored = a = b = 3");
  const assignment = ast.body[0].initializer;
  assert.equal(assignment.type, "AssignmentExpression");
  assert.equal(assignment.right.type, "AssignmentExpression");
});

test("supports semicolons and newline statement separation", () => {
  const ast = parse("fn main() { let a = 1; let b = 2\nreturn a + b }");
  assert.equal(ast.body[0].body.body.length, 3);
});

test("reports a useful location for malformed syntax", () => {
  assert.throws(() => parse("fn main( { }"), error => {
    assert.ok(error instanceof ParserError);
    assert.match(error.message, /Expected parameter name/);
    assert.equal(error.location.line, 1);
    return true;
  });
});

test("rejects variables without a type or initializer", () => {
  assert.throws(() => parse("let value"), /needs a type annotation or an initializer/);
});

test("rejects invalid assignment targets", () => {
  assert.throws(() => parse("(a + b) = 3"), /Invalid assignment target/);
});

test("requires closing braces", () => {
  assert.throws(() => parse("fn main() { let x = 1"), /Expected '}' to close block/);
});

test("preserves source locations in AST nodes", () => {
  const ast = parse("\nlet answer = 42");
  assert.deepEqual(ast.body[0].location, { offset: 1, line: 2, column: 1 });
});
