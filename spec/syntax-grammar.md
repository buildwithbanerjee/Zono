# Zono syntax grammar (draft)

This document describes the parser milestone implemented in `src/parser.js`.
It is a working specification, not a promise that later language versions cannot change it.

## Programs and declarations

A program is a sequence of declarations or statements. A function declaration has the form:

```zono
fn add(a: Int, b: Int) -> Int {
    return a + b
}
```

Parameter types are required. A return type is optional. Function bodies are blocks.

Variable declarations use `let` for immutable bindings and `var` for mutable bindings:

```zono
let answer: Int = 42
var attempts = 0
```

A variable must have either a type annotation or an initializer. Semantic type checking is a later milestone.

## Statements

The parser currently recognizes:
- Function declarations
- Variable declarations
- Return statements
- If / else-if / else statements
- While loops
- Blocks
- Break and continue statements
- Expression statements

A statement ends with a semicolon, a line break, a closing brace, or end-of-file. Newline separation is determined from token source locations. Semicolons are optional when statements occupy separate lines.

## Expressions

The parser currently recognizes integer, float, string, character, and boolean literals; identifiers; grouping; list literals; unary expressions; binary expressions; assignments; function calls; member access; and indexing.

Operator precedence, from lowest to highest:

1. Assignment: `=`, `+=`, `-=`, `*=`, `/=` (right-associative)
2. Logical OR: `or`, `||`
3. Logical AND: `and`, `&&`
4. Equality: `==`, `!=`
5. Comparison: `<`, `<=`, `>`, `>=`
6. Addition and subtraction: `+`, `-`
7. Multiplication, division and remainder: `*`, `/`, `%`
8. Unary: `!`, `not`, unary `+`, unary `-`
9. Postfix: calls, member access, indexing

## Abstract syntax tree

Every AST node has a `type` field and a `location` object containing zero-based source offset and one-based line and column. Nodes use explicit names such as `FunctionDeclaration`, `VariableDeclaration`, `BinaryExpression`, and `CallExpression`.

The parser does not execute programs or perform type checking. Those responsibilities belong to later compiler stages.

## Error handling

Syntax errors throw `ParserError`, which includes a human-readable message and a one-based line and column. The parser stops at the first syntax error in this milestone; error recovery is not yet implemented.
