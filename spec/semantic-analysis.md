# Semantic analysis and type checking (draft)

The semantic analyzer runs after parsing. It does not execute code or generate bytecode.

## Scope and name resolution

- Function signatures are registered before function bodies are checked, allowing recursion and forward function calls.
- Function parameters and local variables are resolved through nested lexical scopes.
- A declaration cannot repeat a name in the same scope.
- A nested scope may shadow a name from an outer scope.
- The initial built-ins are `print` and `println`; each accepts any number of values and returns `Unit`.

## Initial types

The current checker recognizes `Int`, `Float`, `Bool`, `String`, `Char`, `Unit`, `Any`, and `List<T>`.

Local variable types are inferred from their initializer when no annotation is supplied. An explicit annotation is checked against the initializer. Numeric operations promote to `Float` if either operand is `Float`.

## Diagnostics

`analyze(ast)` returns an object with:
- `valid`: whether no semantic diagnostics were produced
- `diagnostics`: messages with source offset, line, and column
- `ast`: the original AST

The checker currently validates declarations, name resolution, function calls, return expressions, boolean conditions, loop-control placement, list element consistency, and basic operators.

## Deliberate limitations

This is an initial semantic milestone, not a complete type system. Class/struct/trait/enum declarations, generic function inference, closures, member definitions, definite-assignment analysis, control-flow-complete return analysis, and flow-sensitive narrowing are not implemented. Member access is parsed but currently reported as not type-checkable. Assignment targets are currently limited to identifiers by the semantic checker.
