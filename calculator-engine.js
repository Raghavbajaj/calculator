(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CalculatorEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_PRECISION_DIGITS = 12;

  function cleanNumber(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return NaN;
    }
    if (Object.is(value, -0) || Math.abs(value) === 0) {
      return 0;
    }
    // Strip floating-point representation noise (e.g. 0.1 + 0.2 -> 0.3)
    var rounded = Number(value.toPrecision(MAX_PRECISION_DIGITS));
    return Math.abs(rounded) === 0 ? 0 : rounded;
  }

  function formatDisplayNumber(value) {
    if (typeof value === 'string') {
      return value;
    }
    if (!Number.isFinite(value)) {
      return 'Error';
    }
    var cleaned = cleanNumber(value);
    if (cleaned === 0) {
      return '0';
    }
    var abs = Math.abs(cleaned);
    if (abs >= 1e12 || (abs > 0 && abs < 1e-7)) {
      return cleaned.toExponential(6).replace(/\.?0+e/, 'e');
    }
    var parts = String(cleaned).split('.');
    var intPart = Number(parts[0]).toLocaleString('en-US');
    return parts.length > 1 ? intPart + '.' + parts[1] : intPart;
  }

  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
      throw new Error('Factorial requires a non-negative integer');
    }
    if (n > 170) {
      throw new Error('Result exceeds maximum value');
    }
    var acc = 1;
    for (var i = 2; i <= n; i += 1) {
      acc *= i;
    }
    return acc;
  }

  function toRadians(deg) {
    return (deg * Math.PI) / 180;
  }

  function normalizeTrig(value) {
    return Math.abs(value) < 1e-12 ? 0 : value;
  }

  /**
   * Tokenizes a mathematical expression into typed tokens without using eval().
   */
  function tokenize(rawInput) {
    var input = String(rawInput || '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/\s+/g, '');

    if (!input) {
      throw new Error('Empty expression');
    }

    var tokens = [];
    var i = 0;

    while (i < input.length) {
      var ch = input[i];

      if ((ch >= '0' && ch <= '9') || ch === '.') {
        var numStr = '';
        var dotSeen = false;
        while (i < input.length && ((input[i] >= '0' && input[i] <= '9') || input[i] === '.')) {
          if (input[i] === '.') {
            if (dotSeen) {
              throw new Error('Invalid number format');
            }
            dotSeen = true;
          }
          numStr += input[i];
          i += 1;
        }
        if (numStr === '.') {
          throw new Error('Invalid number format');
        }
        tokens.push({ type: 'number', value: parseFloat(numStr) });
        continue;
      }

      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
        tokens.push({ type: 'op', value: ch });
        i += 1;
        continue;
      }

      if (ch === '!') {
        tokens.push({ type: 'postfix', value: '!' });
        i += 1;
        continue;
      }

      if (ch === '(' || ch === ')') {
        tokens.push({ type: 'paren', value: ch });
        i += 1;
        continue;
      }

      if (ch === '√') {
        tokens.push({ type: 'func', value: 'sqrt' });
        i += 1;
        continue;
      }

      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
        var word = '';
        while (i < input.length && /[a-zA-Z]/.test(input[i])) {
          word += input[i].toLowerCase();
          i += 1;
        }
        if (word === 'pi') {
          tokens.push({ type: 'number', value: Math.PI });
        } else if (word === 'e') {
          tokens.push({ type: 'number', value: Math.E });
        } else if (
          word === 'sin' ||
          word === 'cos' ||
          word === 'tan' ||
          word === 'ln' ||
          word === 'log' ||
          word === 'sqrt'
        ) {
          tokens.push({ type: 'func', value: word });
        } else {
          throw new Error('Unknown symbol: ' + word);
        }
        continue;
      }

      throw new Error('Unexpected character: ' + ch);
    }

    // Insert implicit multiplication (e.g., 2(3), 2pi, (2)(3), 2sqrt(9))
    var expanded = [];
    for (var j = 0; j < tokens.length; j += 1) {
      var curr = tokens[j];
      if (j > 0) {
        var prev = tokens[j - 1];
        var prevCanMultiply =
          prev.type === 'number' ||
          prev.type === 'postfix' ||
          (prev.type === 'paren' && prev.value === ')') ||
          (prev.type === 'op' && prev.value === '%');
        var currCanMultiply =
          curr.type === 'number' ||
          curr.type === 'func' ||
          (curr.type === 'paren' && curr.value === '(');
        if (prevCanMultiply && currCanMultiply) {
          expanded.push({ type: 'op', value: '*' });
        }
      }
      expanded.push(curr);
    }

    return expanded;
  }

  /**
   * Evaluates a mathematical expression using a recursive-descent parser.
   * Supports +, -, *, /, ^, %, !, parentheses, constants (pi, e), and
   * functions (sin, cos, tan in degrees by default, ln, log, sqrt).
   */
  function evaluate(expression, options) {
    var angleMode = (options && options.angleMode) || 'deg';
    var tokens = tokenize(expression);
    var pos = 0;

    function peek() {
      return tokens[pos];
    }

    function consume() {
      var tok = tokens[pos];
      pos += 1;
      return tok;
    }

    function parseExpression() {
      var left = parseTerm();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      var left = parsePower();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
        var op = consume().value;
        var right = parsePower();
        if (op === '/') {
          if (right === 0) {
            throw new Error('Cannot divide by zero');
          }
          left /= right;
        } else {
          left *= right;
        }
      }
      return left;
    }

    function parsePower() {
      var base = parseUnary();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        // Right-associative exponentiation
        var exponent = parsePower();
        var powered = Math.pow(base, exponent);
        if (!Number.isFinite(powered)) {
          throw new Error('Math error');
        }
        return powered;
      }
      return base;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      var value = parsePrimary();
      while (peek()) {
        if (peek().type === 'postfix' && peek().value === '!') {
          consume();
          value = factorial(value);
        } else if (peek().type === 'op' && peek().value === '%') {
          consume();
          value /= 100;
        } else {
          break;
        }
      }
      return value;
    }

    function applyFunction(fnName, arg) {
      var rad = angleMode === 'deg' ? toRadians(arg) : arg;
      if (fnName === 'sin') {
        return normalizeTrig(Math.sin(rad));
      }
      if (fnName === 'cos') {
        return normalizeTrig(Math.cos(rad));
      }
      if (fnName === 'tan') {
        if (Math.abs(normalizeTrig(Math.cos(rad))) === 0) {
          throw new Error('Undefined tangent');
        }
        return normalizeTrig(Math.tan(rad));
      }
      if (fnName === 'sqrt') {
        if (arg < 0) {
          throw new Error('Invalid square root');
        }
        return Math.sqrt(arg);
      }
      if (fnName === 'ln') {
        if (arg <= 0) {
          throw new Error('Invalid logarithm');
        }
        return Math.log(arg);
      }
      if (fnName === 'log') {
        if (arg <= 0) {
          throw new Error('Invalid logarithm');
        }
        return Math.log10(arg);
      }
      throw new Error('Unknown function: ' + fnName);
    }

    function parsePrimary() {
      var tok = peek();
      if (!tok) {
        throw new Error('Incomplete expression');
      }

      if (tok.type === 'number') {
        consume();
        return tok.value;
      }

      if (tok.type === 'func') {
        var fnName = consume().value;
        var arg;
        if (peek() && peek().type === 'paren' && peek().value === '(') {
          consume();
          arg = parseExpression();
          if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
            throw new Error('Missing closing parenthesis');
          }
          consume();
        } else {
          arg = parseUnary();
        }
        return applyFunction(fnName, arg);
      }

      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        var inner = parseExpression();
        if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
          throw new Error('Missing closing parenthesis');
        }
        consume();
        return inner;
      }

      throw new Error('Invalid expression');
    }

    var result = parseExpression();
    if (pos !== tokens.length) {
      throw new Error('Unexpected trailing token');
    }
    if (!Number.isFinite(result)) {
      throw new Error('Math error');
    }
    return cleanNumber(result);
  }

  function balanceParentheses(expression) {
    var open = 0;
    for (var i = 0; i < expression.length; i += 1) {
      if (expression[i] === '(') open += 1;
      else if (expression[i] === ')') open -= 1;
    }
    if (open > 0) {
      return expression + ')'.repeat(open);
    }
    return expression;
  }

  return {
    cleanNumber: cleanNumber,
    formatDisplayNumber: formatDisplayNumber,
    tokenize: tokenize,
    evaluate: evaluate,
    balanceParentheses: balanceParentheses,
  };
});
