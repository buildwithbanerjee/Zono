/**
 * Zono recursive-descent / Pratt parser.
 * Converts lexer tokens into a location-aware abstract syntax tree.
 */

import { tokenize } from "./lexer.js";

export class ParserError extends Error {
  constructor(message, token) {
    super(`${message} at ${token.line}:${token.column}`);
    this.name = "ParserError";
    this.location = {
      offset: token.offset,
      line: token.line,
      column: token.column
    };
    this.token = token;
  }
}

const BINARY_PRECEDENCE = new Map([
  ["=", 1], ["+=", 1], ["-=", 1], ["*=", 1], ["/=", 1],
  ["or", 2], ["||", 2],
  ["and", 3], ["&&", 3],
  ["==", 4], ["!=", 4],
  ["<", 5], ["<=", 5], [">", 5], [">=", 5],
  ["+", 6], ["-", 6],
  ["*", 7], ["/", 7], ["%", 7]
]);

const ASSIGNMENTS = new Set(["=", "+=", "-=", "*=", "/="]);

export class Parser {
  constructor(tokens) {
    if (!Array.isArray(tokens) || tokens.length === 0 ||
        tokens[tokens.length - 1].type !== "EOF") {
      throw new TypeError("Parser requires a token array ending with EOF");
    }
    this.tokens = tokens;
    this.current = 0;
    this.previous = tokens[0];
  }

  peek() { return this.tokens[this.current]; }

  advance() {
    if (!this.isAtEnd()) this.previous = this.tokens[this.current++];
    return this.previous;
  }

  isAtEnd() { return this.peek().type === "EOF"; }

  check(value) { return this.peek().value === value; }

  match(...values) {
    if (values.some(value => this.check(value))) {
      this.advance();
      return true;
    }
    return false;
  }

  expect(value, message = `Expected '${value}'`) {
    if (this.check(value)) return this.advance();
    throw this.error(message);
  }

  expectType(type, message = `Expected ${type.toLowerCase()}`) {
    if (this.peek().type === type) return this.advance();
    throw this.error(message);
  }

  error(message, token = this.peek()) {
    return new ParserError(message, token);
  }

  node(type, fields, token = this.previous) {
    return {
      type,
      ...fields,
      location: {
        offset: token.offset,
        line: token.line,
        column: token.column
      }
    };
  }

  parseProgram() {
    const start = this.peek();
    const body = [];
    while (!this.isAtEnd()) {
      const before = this.current;
      body.push(this.parseDeclarationOrStatement());
      if (this.current === before) throw this.error("Parser made no progress");
      this.consumeStatementEnd();
    }
    return this.node("Program", { body }, start);
  }

  parseDeclarationOrStatement() {
    if (this.match("fn")) return this.parseFunction(this.previous);
    return this.parseStatement();
  }

  parseFunction(start) {
    const name = this.expectType("IDENTIFIER", "Expected function name");
    this.expect("(", "Expected '(' after function name");
    const params = [];

    if (!this.check(")")) {
      do {
        const paramStart = this.peek();
        const paramName = this.expectType("IDENTIFIER", "Expected parameter name");
        this.expect(":", "Expected ':' after parameter name");
        const paramType = this.parseType();
        params.push(this.node("Parameter", {
          name: paramName.value,
          annotation: paramType
        }, paramStart));
      } while (this.match(","));
    }

    this.expect(")", "Expected ')' after parameters");
    let returnType = null;
    if (this.match("->")) returnType = this.parseType();
    const body = this.parseBlock();
    return this.node("FunctionDeclaration", {
      name: name.value,
      params,
      returnType,
      body
    }, start);
  }

  parseType() {
    const start = this.peek();
    const name = this.expectType("IDENTIFIER", "Expected type name");
    const typeArguments = [];
    if (this.match("<")) {
      do {
        typeArguments.push(this.parseType());
      } while (this.match(","));
      this.expect(">", "Expected '>' after type arguments");
    }
    return this.node("TypeName", { name: name.value, typeArguments }, start);
  }

  parseStatement() {
    if (this.match("let", "var")) return this.parseVariable(this.previous);
    if (this.match("return")) return this.parseReturn(this.previous);
    if (this.match("if")) return this.parseIf(this.previous);
    if (this.match("while")) return this.parseWhile(this.previous);
    if (this.match("{")) return this.parseBlock(this.previous);
    if (this.match("break")) return this.node("BreakStatement", {});
    if (this.match("continue")) return this.node("ContinueStatement", {});

    const start = this.peek();
    const expression = this.parseExpression();
    return this.node("ExpressionStatement", { expression }, start);
  }

  parseVariable(start) {
    const mutable = start.value === "var";
    const name = this.expectType("IDENTIFIER", "Expected variable name");
    let annotation = null;
    if (this.match(":")) annotation = this.parseType();
    let initializer = null;
    if (this.match("=")) initializer = this.parseExpression();
    if (annotation === null && initializer === null) {
      throw this.error("A variable needs a type annotation or an initializer");
    }
    return this.node("VariableDeclaration", {
      name: name.value,
      mutable,
      annotation,
      initializer
    }, start);
  }

  parseReturn(start) {
    const value = this.isStatementEnd() ? null : this.parseExpression();
    return this.node("ReturnStatement", { value }, start);
  }

  parseIf(start) {
    const test = this.parseExpression();
    const consequent = this.parseBlock();
    let alternate = null;
    if (this.match("else")) {
      if (this.match("if")) alternate = this.parseIf(this.previous);
      else alternate = this.parseBlock();
    }
    return this.node("IfStatement", { test, consequent, alternate }, start);
  }

  parseWhile(start) {
    const test = this.parseExpression();
    const body = this.parseBlock();
    return this.node("WhileStatement", { test, body }, start);
  }

  parseBlock(start = null) {
    if (start === null) {
      this.expect("{", "Expected '{' to start block");
      start = this.previous;
    }
    const body = [];
    while (!this.check("}") && !this.isAtEnd()) {
      const before = this.current;
      body.push(this.parseDeclarationOrStatement());
      if (this.current === before) throw this.error("Parser made no progress");
      this.consumeStatementEnd();
    }
    this.expect("}", "Expected '}' to close block");
    return this.node("BlockStatement", { body }, start);
  }

  isStatementEnd() {
    return this.check(";") || this.check("}") || this.isAtEnd() ||
      this.peek().line > this.previous.line;
  }

  consumeStatementEnd() {
    if (this.match(";")) return;
    if (this.check("}") || this.isAtEnd()) return;
    if (this.peek().line > this.previous.line) return;
    throw this.error("Expected a semicolon or a new line between statements");
  }

  parseExpression(minPrecedence = 1) {
    let left = this.parseUnary();

    while (true) {
      const operator = this.peek().value;
      const precedence = BINARY_PRECEDENCE.get(operator);
      if (precedence === undefined || precedence < minPrecedence) break;

      const token = this.advance();
      const rightAssociative = ASSIGNMENTS.has(operator);
      const right = this.parseExpression(precedence + (rightAssociative ? 0 : 1));
      if (rightAssociative && left.type !== "Identifier" &&
          left.type !== "MemberExpression" && left.type !== "IndexExpression") {
        throw this.error("Invalid assignment target", token);
      }
      left = this.node(ASSIGNMENTS.has(operator) ? "AssignmentExpression" : "BinaryExpression", {
        operator,
        left,
        right
      }, token);
    }
    return left;
  }

  parseUnary() {
    if (this.match("!", "-", "+", "not")) {
      const operator = this.previous;
      const argument = this.parseUnary();
      return this.node("UnaryExpression", {
        operator: operator.value,
        argument
      }, operator);
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let expression = this.parsePrimary();
    while (true) {
      if (this.match("(")) {
        const args = [];
        if (!this.check(")")) {
          do { args.push(this.parseExpression()); } while (this.match(","));
        }
        this.expect(")", "Expected ')' after arguments");
        expression = this.node("CallExpression", {
          callee: expression,
          arguments: args
        });
      } else if (this.match("[")) {
        const index = this.parseExpression();
        this.expect("]", "Expected ']' after index");
        expression = this.node("IndexExpression", { object: expression, index });
      } else if (this.match(".")) {
        const property = this.expectType("IDENTIFIER", "Expected property name after '.'");
        expression = this.node("MemberExpression", {
          object: expression,
          property: property.value
        }, property);
      } else break;
    }
    return expression;
  }

  parsePrimary() {
    const token = this.peek();
    if (token.type === "INTEGER") {
      this.advance();
      return this.node("IntegerLiteral", { value: Number(token.value), raw: token.value }, token);
    }
    if (token.type === "FLOAT") {
      this.advance();
      return this.node("FloatLiteral", { value: Number(token.value), raw: token.value }, token);
    }
    if (token.type === "STRING") { this.advance(); return this.node("StringLiteral", { value: token.value }, token); }
    if (token.type === "CHAR") { this.advance(); return this.node("CharLiteral", { value: token.value }, token); }
    if (this.match("true", "false")) {
      return this.node("BooleanLiteral", { value: token.value === "true" }, token);
    }
    if (token.type === "IDENTIFIER") { this.advance(); return this.node("Identifier", { name: token.value }, token); }
    if (this.match("(")) {
      const expression = this.parseExpression();
      this.expect(")", "Expected ')' after expression");
      return this.node("GroupingExpression", { expression }, token);
    }
    if (this.match("[")) {
      const elements = [];
      if (!this.check("]")) {
        do { elements.push(this.parseExpression()); } while (this.match(","));
      }
      this.expect("]", "Expected ']' after list elements");
      return this.node("ListExpression", { elements }, token);
    }
    throw this.error("Expected an expression");
  }
}

export function parseTokens(tokens) {
  return new Parser(tokens).parseProgram();
}

export function parse(source) {
  return parseTokens(tokenize(source));
}
