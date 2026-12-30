# Zono lexical grammar (draft)

This is the working specification for lexer milestone 0.1.0-dev.1. It may change before the parser milestone.

## Whitespace and comments

Spaces, tabs, carriage returns, and line feeds separate tokens. Line comments begin with // and continue to the end of the line. Block comments use /* and */ and may nest.

## Identifiers

An identifier starts with an ASCII letter or underscore and continues with ASCII letters, digits, or underscores.

## Literals

- Integer: one or more decimal digits.
- Float: decimal digits, a dot, then one or more decimal digits.
- String: double-quoted text.
- Character: single-quoted text containing exactly one Unicode code point.
- Escapes: backslash-n, backslash-r, backslash-t, backslash-0, escaped quote, and escaped backslash.

Numeric separators, hexadecimal numbers, exponent notation, and multiline strings are not part of this milestone.

## Keywords

fn, let, var, if, else, while, for, in, return, true, false, class, struct, trait, enum, match, import, export, break, continue, and, or, not.

## Operators and punctuation

Multi-character operators are recognized before single-character tokens. The exact initial token set is implemented in src/lexer.js.

## Source locations

Every token includes a one-based line and column, plus a zero-based source offset. An explicit EOF token is always emitted.
