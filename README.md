# Zono

**A programming language designed to make computer science understandable.**

Zono is an educational, open-source programming language built around two ideas:

1. **Readable programming:** express algorithms without unnecessary syntactic overhead.
2. **Observable execution:** inspect what a program actually does, step by step.

Zono is not designed to hide computer science. It is designed to help learners understand what the computer is doing.

## Status

Zono is in early development. No stable release is available yet.

- [x] Initial repository structure
- [x] Lexer foundation
- [x] Initial parser and abstract syntax tree (under active testing)
- [x] Initial semantic analysis and type checking (under active testing)
- [ ] Bytecode format and compiler
- [ ] Virtual machine
- [ ] Runtime execution events
- [ ] Conformance and regression tests

## Development

Requirements: Node.js 20 or later.

    npm test
    npm run lex -- examples/hello.zno
    npm run parse -- examples/hello.zno
    npm run check -- examples/hello.zno

## Example

This is a design example. Not every construct is implemented yet.

    fn main() {
        let greeting = "Hello, Zono"
        print(greeting)
    }

## Design principles

- Clear syntax with low boilerplate.
- Static typing with inference where it improves readability.
- Progressive exposure to data structures, memory, and execution.
- A custom Zono bytecode and virtual machine.
- Execution visualizations must be driven by real VM events, never invented traces.
- Keep the core language free and open source. Curriculum and classroom tooling may be distributed separately as Zono Education.

## Layout

- src/: language implementation (`lexer.js`, `parser.js`, `semantic.js`, and CLI tools)
- tests/: lexer and parser regression tests
- tests/: automated tests
- spec/: lexical, syntax, and semantic analysis drafts
- examples/: example Zono programs

## Contributing

The project is in its foundational stage. Open an issue before making large language-design changes so the grammar and implementation remain consistent.

## License

A license has not been selected yet. Until one is added, do not assume the repository grants permission to redistribute or modify the code.
