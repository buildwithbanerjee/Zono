/**
 * Zono semantic analysis and initial static type checker.
 *
 * The analyzer walks parser AST nodes, builds lexical scopes, resolves names,
 * infers local types, and reports diagnostics without executing source code.
 */

const BUILTINS = new Map([
  ["print", { parameters: ["Any"], returnType: "Unit", variadic: true }],
  ["println", { parameters: ["Any"], returnType: "Unit", variadic: true }]
]);

export class SemanticError extends Error {
  constructor(diagnostics) {
    super(diagnostics.map(item => item.message).join("\n"));
    this.name = "SemanticError";
    this.diagnostics = diagnostics;
  }
}

class Scope {
  constructor(parent = null) {
    this.parent = parent;
    this.values = new Map();
  }

  define(name, symbol) {
    if (this.values.has(name)) return false;
    this.values.set(name, symbol);
    return true;
  }

  lookup(name) {
    for (let scope = this; scope; scope = scope.parent) {
      if (scope.values.has(name)) return scope.values.get(name);
    }
    return null;
  }
}

const NUMERIC = new Set(["Int", "Float"]);
const PRIMITIVES = new Set(["Int", "Float", "Bool", "String", "Char", "Unit", "Any"]);

function typeName(type) {
  if (typeof type === "string") return type;
  if (!type) return "Unit";
  if (type.kind === "List") return `List<${typeName(type.element)}>`;
  if (type.kind === "Function") {
    return `fn(${type.parameters.map(typeName).join(", ")}) -> ${typeName(type.returns)}`;
  }
  return String(type);
}

function listType(element) {
  return { kind: "List", element };
}

function functionType(parameters, returns) {
  return { kind: "Function", parameters, returns };
}

function sameType(left, right) {
  if (left === "Any" || right === "Any") return true;
  if (left === right) return true;
  if (left?.kind === "List" && right?.kind === "List") {
    return sameType(left.element, right.element);
  }
  return false;
}

function isNumeric(type) {
  return NUMERIC.has(type);
}

export class SemanticAnalyzer {
  constructor() {
    this.diagnostics = [];
    this.scope = new Scope();
    this.currentFunction = null;
    this.loopDepth = 0;
    this.functions = new Map();
  }

  report(message, node) {
    const location = node?.location ?? { offset: 0, line: 1, column: 1 };
    this.diagnostics.push({
      message,
      location: {
        offset: location.offset,
        line: location.line,
        column: location.column
      }
    });
  }

  define(name, symbol, node) {
    if (!this.scope.define(name, symbol)) {
      this.report(`'${name}' is already declared in this scope`, node);
      return false;
    }
    return true;
  }

  resolve(name, node) {
    const symbol = this.scope.lookup(name);
    if (!symbol) this.report(`Undefined name '${name}'`, node);
    return symbol;
  }

  resolveType(node) {
    if (!node) return "Unit";
    const name = node.name;
    if (name === "List") {
      if (node.typeArguments.length !== 1) {
        this.report("List requires exactly one type argument", node);
        return listType("Any");
      }
      return listType(this.resolveType(node.typeArguments[0]));
    }
    if (!PRIMITIVES.has(name)) {
      this.report(`Unknown type '${name}'`, node);
      return "Any";
    }
    if (node.typeArguments.length) {
      this.report(`Type '${name}' does not accept type arguments`, node);
    }
    return name;
  }

  analyze(program) {
    if (!program || program.type !== "Program" || !Array.isArray(program.body)) {
      throw new TypeError("SemanticAnalyzer requires a Program AST");
    }

    this.diagnostics = [];
    this.scope = new Scope();
    this.currentFunction = null;
    this.loopDepth = 0;
    this.functions = new Map();

    for (const [name, signature] of BUILTINS) {
      this.scope.define(name, {
        kind: "function",
        type: functionType(signature.parameters, signature.returnType),
        variadic: signature.variadic,
        builtin: true
      });
    }

    // Register all function signatures first, allowing forward calls and recursion.
    for (const statement of program.body) {
      if (statement.type !== "FunctionDeclaration") continue;
      const parameterTypes = statement.params.map(param => this.resolveType(param.annotation));
      const returnType = statement.returnType ? this.resolveType(statement.returnType) : "Unit";
      const symbol = {
        kind: "function",
        type: functionType(parameterTypes, returnType),
        declaration: statement
      };
      if (this.define(statement.name, symbol, statement)) {
        this.functions.set(statement.name, symbol);
      }
    }

    for (const statement of program.body) {
      if (statement.type === "FunctionDeclaration") this.visitFunction(statement);
      else this.visitStatement(statement);
    }

    return {
      valid: this.diagnostics.length === 0,
      diagnostics: [...this.diagnostics],
      ast: program
    };
  }

  visitFunction(node) {
    const symbol = this.functions.get(node.name);
    if (!symbol) return;
    const previousScope = this.scope;
    const previousFunction = this.currentFunction;
    this.scope = new Scope(previousScope);
    this.currentFunction = {
      name: node.name,
      returnType: symbol.type.returns,
      sawReturn: false
    };

    node.params.forEach((param, index) => {
      this.define(param.name, {
        kind: "variable",
        type: symbol.type.parameters[index],
        mutable: false,
        initialized: true
      }, param);
    });

    this.visitBlockContents(node.body);
    if (symbol.type.returns !== "Unit" && !this.currentFunction.sawReturn) {
      this.report(`Function '${node.name}' must return ${typeName(symbol.type.returns)}`, node);
    }

    this.scope = previousScope;
    this.currentFunction = previousFunction;
  }

  visitBlockContents(block) {
    for (const statement of block.body) this.visitStatement(statement);
  }

  visitBlock(block) {
    const previous = this.scope;
    this.scope = new Scope(previous);
    this.visitBlockContents(block);
    this.scope = previous;
  }

  visitStatement(node) {
    switch (node.type) {
      case "BlockStatement":
        this.visitBlock(node);
        break;
      case "VariableDeclaration": {
        const declared = node.annotation ? this.resolveType(node.annotation) : null;
        const actual = node.initializer ? this.visitExpression(node.initializer) : null;
        const type = declared ?? actual;
        if (declared && actual && !sameType(declared, actual)) {
          this.report(`Cannot assign ${typeName(actual)} to variable '${node.name}' of type ${typeName(declared)}`, node);
        }
        this.define(node.name, {
          kind: "variable",
          type: type ?? "Any",
          mutable: node.mutable,
          initialized: Boolean(node.initializer)
        }, node);
        break;
      }
      case "ExpressionStatement":
        this.visitExpression(node.expression);
        break;
      case "ReturnStatement": {
        if (!this.currentFunction) {
          this.report("Return statement is only valid inside a function", node);
          if (node.value) this.visitExpression(node.value);
          break;
        }
        this.currentFunction.sawReturn = true;
        const actual = node.value ? this.visitExpression(node.value) : "Unit";
        const expected = this.currentFunction.returnType;
        if (!sameType(expected, actual)) {
          this.report(`Function '${this.currentFunction.name}' returns ${typeName(expected)}, but this return has type ${typeName(actual)}`, node);
        }
        break;
      }
      case "IfStatement": {
        const testType = this.visitExpression(node.test);
        if (testType !== "Bool" && testType !== "Any") {
          this.report(`If condition must be Bool, received ${typeName(testType)}`, node.test);
        }
        this.visitBlock(node.consequent);
        if (node.alternate) {
          if (node.alternate.type === "IfStatement") this.visitStatement(node.alternate);
          else this.visitBlock(node.alternate);
        }
        break;
      }
      case "WhileStatement": {
        const testType = this.visitExpression(node.test);
        if (testType !== "Bool" && testType !== "Any") {
          this.report(`While condition must be Bool, received ${typeName(testType)}`, node.test);
        }
        this.loopDepth++;
        this.visitBlock(node.body);
        this.loopDepth--;
        break;
      }
      case "BreakStatement":
      case "ContinueStatement":
        if (this.loopDepth === 0) {
          this.report(`${node.type === "BreakStatement" ? "break" : "continue"} is only valid inside a loop`, node);
        }
        break;
      default:
        this.report(`Unsupported statement node '${node.type}'`, node);
    }
  }

  visitExpression(node) {
    switch (node.type) {
      case "IntegerLiteral": return "Int";
      case "FloatLiteral": return "Float";
      case "StringLiteral": return "String";
      case "CharLiteral": return "Char";
      case "BooleanLiteral": return "Bool";
      case "GroupingExpression": return this.visitExpression(node.expression);
      case "ListExpression": {
        if (node.elements.length === 0) return listType("Any");
        const types = node.elements.map(item => this.visitExpression(item));
        const first = types[0];
        for (const type of types.slice(1)) {
          if (!sameType(first, type)) {
            this.report("List elements must have a consistent type", node);
            return listType("Any");
          }
        }
        return listType(first);
      }
      case "Identifier": {
        const symbol = this.resolve(node.name, node);
        if (!symbol) return "Any";
        if (symbol.kind === "function") return symbol.type;
        return symbol.type;
      }
      case "UnaryExpression": {
        const argument = this.visitExpression(node.argument);
        if (node.operator === "!" || node.operator === "not") {
          if (argument !== "Bool" && argument !== "Any") this.report("Logical negation requires Bool", node);
          return "Bool";
        }
        if (!isNumeric(argument) && argument !== "Any") {
          this.report(`Unary '${node.operator}' requires a numeric value`, node);
        }
        return argument;
      }
      case "BinaryExpression":
        return this.visitBinary(node);
      case "AssignmentExpression":
        return this.visitAssignment(node);
      case "CallExpression":
        return this.visitCall(node);
      case "MemberExpression":
        this.visitExpression(node.object);
        this.report(`Member access '.${node.property}' cannot be type-checked until member definitions are implemented`, node);
        return "Any";
      case "IndexExpression": {
        const objectType = this.visitExpression(node.object);
        const indexType = this.visitExpression(node.index);
        if (objectType?.kind === "List") {
          if (indexType !== "Int" && indexType !== "Any") this.report("List index must be Int", node.index);
          return objectType.element;
        }
        if (objectType !== "Any") this.report(`Cannot index a value of type ${typeName(objectType)}`, node);
        return "Any";
      }
      default:
        this.report(`Unsupported expression node '${node.type}'`, node);
        return "Any";
    }
  }

  visitBinary(node) {
    const left = this.visitExpression(node.left);
    const right = this.visitExpression(node.right);
    const operator = node.operator;

    if (["and", "or", "&&", "||"].includes(operator)) {
      if (![left, right].every(type => type === "Bool" || type === "Any")) {
        this.report(`Operator '${operator}' requires Bool operands`, node);
      }
      return "Bool";
    }
    if (["==", "!="].includes(operator)) {
      if (!sameType(left, right)) this.report(`Cannot compare ${typeName(left)} with ${typeName(right)}`, node);
      return "Bool";
    }
    if (["<", "<=", ">", ">="].includes(operator)) {
      if (!(isNumeric(left) && isNumeric(right)) &&
          !(left === right && ["String", "Char"].includes(left)) &&
          left !== "Any" && right !== "Any") {
        this.report(`Operator '${operator}' requires compatible ordered values`, node);
      }
      return "Bool";
    }
    if (operator === "+" && left === "String" && right === "String") return "String";
    if (isNumeric(left) && isNumeric(right)) {
      return left === "Float" || right === "Float" ? "Float" : "Int";
    }
    if (left !== "Any" && right !== "Any") {
      this.report(`Operator '${operator}' cannot be applied to ${typeName(left)} and ${typeName(right)}`, node);
    }
    return "Any";
  }

  visitAssignment(node) {
    const target = node.left;
    if (target.type !== "Identifier") {
      this.visitExpression(target);
      this.visitExpression(node.right);
      this.report("Assignments currently require a variable name on the left", node);
      return "Any";
    }
    const symbol = this.resolve(target.name, target);
    const valueType = this.visitExpression(node.right);
    if (!symbol) return "Any";
    if (symbol.kind !== "variable") {
      this.report(`Cannot assign to function '${target.name}'`, target);
    } else {
      if (!symbol.mutable) this.report(`Cannot reassign immutable variable '${target.name}'`, target);
      if (!sameType(symbol.type, valueType)) {
        this.report(`Cannot assign ${typeName(valueType)} to ${typeName(symbol.type)} variable '${target.name}'`, node);
      }
      if (node.operator !== "=" && !isNumeric(symbol.type) && symbol.type !== "Any") {
        this.report(`Compound assignment requires a numeric variable, received ${typeName(symbol.type)}`, node);
      }
    }
    return symbol.type ?? "Any";
  }

  visitCall(node) {
    const calleeType = this.visitExpression(node.callee);
    const argumentTypes = node.arguments.map(argument => this.visitExpression(argument));
    if (calleeType?.kind !== "Function") {
      if (calleeType !== "Any") this.report("Value is not callable", node.callee);
      return "Any";
    }
    const symbol = node.callee.type === "Identifier" ? this.scope.lookup(node.callee.name) : null;
    if (!symbol?.variadic && argumentTypes.length !== calleeType.parameters.length) {
      this.report(`Expected ${calleeType.parameters.length} arguments, received ${argumentTypes.length}`, node);
    }
    if (!symbol?.variadic) {
      argumentTypes.forEach((actual, index) => {
        const expected = calleeType.parameters[index];
        if (expected && !sameType(expected, actual)) {
          this.report(`Argument ${index + 1} expects ${typeName(expected)}, received ${typeName(actual)}`, node.arguments[index]);
        }
      });
    }
    return calleeType.returns;
  }
}

export function analyze(program) {
  return new SemanticAnalyzer().analyze(program);
}

export function analyzeSource(source) {
  // Kept separate from parse to make each compiler stage independently testable.
  return analyze(source);
}
