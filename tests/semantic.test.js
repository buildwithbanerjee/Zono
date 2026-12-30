import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser.js";
import { analyze, analyzeSource, SemanticAnalyzer } from "../src/semantic.js";

const check = source => analyze(parse(source));

test("accepts typed functions, inferred locals and builtin print", () => {
  const result = check(`fn add(a: Int, b: Int) -> Int {
    let total = a + b
    return total
  }
  fn main() {
    let answer = add(20, 22)
    print(answer)
  }`);
  assert.equal(result.valid, true);
  assert.deepEqual(result.diagnostics, []);
});

test("resolves forward function calls and recursion", () => {
  const result = check(`fn first() -> Int { return second() }
  fn second() -> Int { return 2 }`);
  assert.equal(result.valid, true);
});

test("reports undefined names", () => {
  const result = check("fn main() { print(missing) }");
  assert.equal(result.valid, false);
  assert.match(result.diagnostics[0].message, /Undefined name 'missing'/);
  assert.equal(result.diagnostics[0].location.line, 1);
});

test("reports duplicate declarations in the same scope", () => {
  const result = check("fn main() { let count = 1\nlet count = 2 }");
  assert.ok(result.diagnostics.some(item => /already declared/.test(item.message)));
});

test("allows shadowing in nested scopes", () => {
  const result = check("fn main() { let value = 1\n{ let value = 2 } }");
  assert.equal(result.valid, true);
});

test("checks annotations and inferred assignment types", () => {
  const result = check("fn main() { let count: Int = \"wrong\" }");
  assert.ok(result.diagnostics.some(item => /Cannot assign String/.test(item.message)));
});

test("prevents reassignment of immutable variables", () => {
  const result = check("fn main() { let count = 1\ncount = 2 }");
  assert.ok(result.diagnostics.some(item => /immutable variable/.test(item.message)));
});

test("allows mutation of mutable variables with matching types", () => {
  const result = check("fn main() { var count = 1\ncount += 2 }");
  assert.equal(result.valid, true);
});

test("checks function argument count and argument types", () => {
  const result = check(`fn add(a: Int, b: Int) -> Int { return a + b }
    fn main() { add("one") }`);
  assert.ok(result.diagnostics.some(item => /Expected 2 arguments, received 1/.test(item.message)));
  assert.ok(result.diagnostics.some(item => /expects Int, received String/.test(item.message)));
});

test("checks return types", () => {
  const result = check('fn answer() -> Int { return "forty-two" }');
  assert.ok(result.diagnostics.some(item => /returns Int, but this return has type String/.test(item.message)));
});

test("checks boolean conditions and loop control placement", () => {
  const result = check("fn main() { if 42 { break } }");
  assert.ok(result.diagnostics.some(item => /If condition must be Bool/.test(item.message)));
  assert.ok(result.diagnostics.some(item => /break is only valid inside a loop/.test(item.message)));
});

test("infers list element types and checks indexes", () => {
  const result = check("fn main() { let values = [1, 2, 3]\nlet first = values[0] }");
  assert.equal(result.valid, true);
});

test("rejects mixed-type list elements and invalid indexing", () => {
  const result = check('fn main() { let values = [1, "two"]\nlet item = values[false] }');
  assert.ok(result.diagnostics.some(item => /consistent type/.test(item.message)));
  assert.ok(result.diagnostics.some(item => /List index must be Int/.test(item.message)));
});

test("reports unknown type names", () => {
  const result = check("fn main(value: Mystery) { }");
  assert.ok(result.diagnostics.some(item => /Unknown type 'Mystery'/.test(item.message)));
});

test("analyzer rejects non-program input", () => {
  assert.throws(() => new SemanticAnalyzer().analyze({ type: "Nope" }), /requires a Program AST/);
});

test("analyzeSource runs the complete front-end pipeline", () => {
  const result = analyzeSource("fn main() { let ready = true\nif ready { print(1) } }");
  assert.equal(result.valid, true);
});
