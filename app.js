(function () {
  'use strict';

  var Engine = window.CalculatorEngine;
  var STORAGE_KEY_HISTORY = 'calibre.history.v1';
  var STORAGE_KEY_THEME = 'calibre.theme.v1';
  var MAX_HISTORY_ITEMS = 30;
  var OPERATORS = ['+', '−', '×', '÷', '^'];

  var state = {
    expression: '',
    lastResult: null,
    lastBinaryOp: null,
    justEvaluated: false,
    error: null,
    mode: 'standard',
    angleMode: 'deg',
    historyOpen: false,
    history: loadHistory(),
  };

  var el = {
    shell: document.getElementById('calculator-shell'),
    expression: document.getElementById('expression-display'),
    result: document.getElementById('result-display'),
    preview: document.getElementById('preview-display'),
    angleIndicator: document.getElementById('angle-indicator'),
    angleKey: document.getElementById('key-angle'),
    copyFeedback: document.getElementById('copy-feedback'),
    sciPad: document.getElementById('sci-pad'),
    modeStandard: document.getElementById('mode-standard'),
    modeScientific: document.getElementById('mode-scientific'),
    themeToggle: document.getElementById('btn-theme-toggle'),
    historyToggle: document.getElementById('btn-history-toggle'),
    historyPanel: document.getElementById('history-panel'),
    historyList: document.getElementById('history-list'),
    historyEmpty: document.getElementById('history-empty'),
    historyClear: document.getElementById('btn-history-clear'),
    clearKey: document.getElementById('key-clear'),
  };

  var copyTimer = null;

  function loadHistory() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
    } catch (_err) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(state.history));
    } catch (_err) {
      // Storage may be unavailable in restricted contexts
    }
  }

  function loadTheme() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY_THEME);
      if (saved === 'light' || saved === 'dark') {
        return saved;
      }
    } catch (_err) {
      // Ignore storage errors
    }
    return 'dark';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    el.themeToggle.setAttribute(
      'aria-label',
      theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    );
    try {
      localStorage.setItem(STORAGE_KEY_THEME, theme);
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function isOperator(ch) {
    return OPERATORS.indexOf(ch) !== -1;
  }

  function getLastNumberSegment(expr) {
    var match = expr.match(/(\d*\.?\d+)$/);
    return match ? match[1] : '';
  }

  function extractLastBinaryOp(expr) {
    // Capture simple trailing binary operation for repeated "=" (e.g. 5+2 -> +2)
    var match = expr.match(/([+−×÷^])(\(?[−-]?\d*\.?\d+\)?)$/);
    return match ? match[1] + match[2] : null;
  }

  function formatExpressionForDisplay(expr) {
    return expr
      .replace(/([+×÷^])/g, ' $1 ')
      .replace(/([^(\s])−/g, '$1 − ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function inputDigit(digit) {
    if (state.error) {
      state.error = null;
      state.expression = '';
    }
    if (state.justEvaluated) {
      state.expression = digit;
      state.justEvaluated = false;
      state.lastBinaryOp = null;
    } else {
      var segment = getLastNumberSegment(state.expression);
      if (segment === '0' && digit !== '0') {
        state.expression = state.expression.slice(0, -1) + digit;
      } else if (segment === '0' && digit === '0') {
        return;
      } else {
        state.expression += digit;
      }
    }
    render();
  }

  function inputDecimal() {
    if (state.error || state.justEvaluated) {
      state.error = null;
      state.justEvaluated = false;
      state.expression = '0.';
      render();
      return;
    }
    var segment = getLastNumberSegment(state.expression);
    if (segment.indexOf('.') !== -1) {
      return;
    }
    if (!segment) {
      var lastChar = state.expression.slice(-1);
      state.expression += lastChar === ')' || lastChar === 'π' || lastChar === 'e' ? '×0.' : '0.';
    } else {
      state.expression += '.';
    }
    render();
  }

  function inputOperator(op) {
    if (state.error) {
      state.error = null;
      state.expression = state.lastResult !== null ? String(state.lastResult) : '0';
    }
    if (state.justEvaluated) {
      state.expression = String(state.lastResult);
      state.justEvaluated = false;
    }
    if (!state.expression) {
      if (op === '−') {
        state.expression = '−';
        render();
      }
      return;
    }
    var last = state.expression.slice(-1);
    if (isOperator(last)) {
      state.expression = state.expression.slice(0, -1) + op;
    } else if (last === '(' && op !== '−') {
      return;
    } else {
      state.expression += op;
    }
    render();
  }

  function inputFunction(fnToken) {
    if (state.error || state.justEvaluated) {
      state.error = null;
      state.justEvaluated = false;
      state.expression = '';
    }
    state.expression += fnToken;
    render();
  }

  function inputConstant(sym) {
    if (state.error || state.justEvaluated) {
      state.error = null;
      state.justEvaluated = false;
      state.expression = '';
    }
    state.expression += sym;
    render();
  }

  function inputParen(paren) {
    if (state.error) {
      state.error = null;
      state.expression = '';
    }
    if (state.justEvaluated && paren === '(') {
      state.justEvaluated = false;
      state.expression = '(';
      render();
      return;
    }
    if (paren === ')') {
      var openCount = (state.expression.match(/\(/g) || []).length;
      var closeCount = (state.expression.match(/\)/g) || []).length;
      if (closeCount >= openCount) {
        return;
      }
    }
    state.justEvaluated = false;
    state.expression += paren;
    render();
  }

  function inputPercent() {
    if (state.error) {
      return;
    }
    if (state.justEvaluated && state.lastResult !== null) {
      state.expression = String(state.lastResult) + '%';
      state.justEvaluated = false;
      evaluateExpression();
      return;
    }
    if (!state.expression || isOperator(state.expression.slice(-1))) {
      return;
    }
    state.expression += '%';
    render();
  }

  function toggleNegate() {
    if (state.error) {
      return;
    }
    if (state.justEvaluated && state.lastResult !== null) {
      state.lastResult = Engine.cleanNumber(-state.lastResult);
      state.expression = String(state.lastResult);
      render();
      return;
    }
    if (!state.expression) {
      state.expression = '−';
      render();
      return;
    }
    // Wrap or unwrap the trailing number segment in a negated form
    var negWrapped = state.expression.match(/\(−(\d*\.?\d+)\)$/);
    if (negWrapped) {
      state.expression = state.expression.slice(0, -negWrapped[0].length) + negWrapped[1];
      render();
      return;
    }
    var simpleNeg = state.expression.match(/^−(\d*\.?\d+)$/);
    if (simpleNeg) {
      state.expression = simpleNeg[1];
      render();
      return;
    }
    var trailing = state.expression.match(/(\d*\.?\d+)$/);
    if (trailing) {
      var prefix = state.expression.slice(0, -trailing[1].length);
      state.expression = prefix === '' ? '−' + trailing[1] : prefix + '(−' + trailing[1] + ')';
      render();
    }
  }

  function handleBackspace() {
    if (state.error) {
      handleClear();
      return;
    }
    if (state.justEvaluated) {
      handleClear();
      return;
    }
    // Delete full function token (e.g. "sin(") in one press
    var fnMatch = state.expression.match(/(sin|cos|tan|log|ln|√)\($/);
    if (fnMatch) {
      state.expression = state.expression.slice(0, -fnMatch[0].length);
    } else {
      state.expression = state.expression.slice(0, -1);
    }
    render();
  }

  function handleClear() {
    state.expression = '';
    state.lastResult = null;
    state.lastBinaryOp = null;
    state.justEvaluated = false;
    state.error = null;
    render();
  }

  function evaluateExpression() {
    var exprToRun = state.expression;

    if (state.justEvaluated && state.lastResult !== null && state.lastBinaryOp) {
      exprToRun = String(state.lastResult) + state.lastBinaryOp;
    }

    if (!exprToRun) {
      return;
    }

    // Trim trailing binary operator before evaluating
    while (exprToRun.length > 0 && isOperator(exprToRun.slice(-1))) {
      exprToRun = exprToRun.slice(0, -1);
    }
    if (!exprToRun) {
      return;
    }

    var balanced = Engine.balanceParentheses(exprToRun);

    try {
      var computed = Engine.evaluate(balanced, { angleMode: state.angleMode });
      var repeatedOp = extractLastBinaryOp(balanced);
      state.history.unshift({
        expression: formatExpressionForDisplay(balanced),
        rawExpression: balanced,
        result: computed,
        formattedResult: Engine.formatDisplayNumber(computed),
      });
      if (state.history.length > MAX_HISTORY_ITEMS) {
        state.history.length = MAX_HISTORY_ITEMS;
      }
      saveHistory();

      state.expression = balanced;
      state.lastResult = computed;
      state.lastBinaryOp = repeatedOp;
      state.justEvaluated = true;
      state.error = null;
    } catch (err) {
      state.error = err && err.message ? err.message : 'Error';
      state.justEvaluated = false;
    }
    render();
  }

  function computeLivePreview() {
    if (state.error || state.justEvaluated || !state.expression) {
      return '';
    }
    var trimmed = state.expression;
    if (isOperator(trimmed.slice(-1)) || trimmed.slice(-1) === '(') {
      return '';
    }
    var balanced = Engine.balanceParentheses(trimmed);
    // Skip redundant preview for a plain single number
    if (/^−?\d*\.?\d+$/.test(balanced)) {
      return '';
    }
    try {
      var val = Engine.evaluate(balanced, { angleMode: state.angleMode });
      return '= ' + Engine.formatDisplayNumber(val);
    } catch (_err) {
      return '';
    }
  }

  function renderHistory() {
    el.historyList.innerHTML = '';
    el.historyEmpty.hidden = state.history.length > 0;

    state.history.forEach(function (entry) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item-btn';
      btn.innerHTML =
        '<span class="history-expr"></span><span class="history-res"></span>';
      btn.querySelector('.history-expr').textContent = entry.expression + ' =';
      btn.querySelector('.history-res').textContent = entry.formattedResult;
      btn.addEventListener('click', function () {
        state.expression = String(entry.result);
        state.lastResult = entry.result;
        state.justEvaluated = false;
        state.error = null;
        render();
      });
      li.appendChild(btn);
      el.historyList.appendChild(li);
    });
  }

  function adjustDisplaySize(text) {
    el.result.classList.remove('is-medium', 'is-compact', 'is-error');
    if (state.error) {
      el.result.classList.add('is-error');
      return;
    }
    if (text.length > 14) {
      el.result.classList.add('is-compact');
    } else if (text.length > 9) {
      el.result.classList.add('is-medium');
    }
  }

  function render() {
    var mainText;
    if (state.error) {
      mainText = state.error;
      el.expression.textContent = formatExpressionForDisplay(state.expression);
    } else if (state.justEvaluated) {
      mainText = Engine.formatDisplayNumber(state.lastResult);
      el.expression.textContent = formatExpressionForDisplay(state.expression) + ' =';
    } else {
      mainText = state.expression ? formatExpressionForDisplay(state.expression) : '0';
      el.expression.textContent = '';
    }

    el.result.textContent = mainText;
    adjustDisplaySize(mainText);
    el.preview.textContent = computeLivePreview();
    el.clearKey.textContent = state.expression || state.error ? 'C' : 'AC';

    var isSci = state.mode === 'scientific';
    el.sciPad.hidden = !isSci;
    el.angleIndicator.hidden = !isSci;
    el.angleIndicator.textContent = state.angleMode.toUpperCase();
    el.angleKey.textContent = state.angleMode.toUpperCase();
    el.shell.classList.toggle('is-scientific', isSci);

    el.modeStandard.classList.toggle('is-active', !isSci);
    el.modeStandard.setAttribute('aria-selected', String(!isSci));
    el.modeScientific.classList.toggle('is-active', isSci);
    el.modeScientific.setAttribute('aria-selected', String(isSci));

    el.historyPanel.hidden = !state.historyOpen;
    el.historyToggle.classList.toggle('is-active', state.historyOpen);
    el.historyToggle.setAttribute('aria-expanded', String(state.historyOpen));
    renderHistory();
  }

  function showCopyToast(message) {
    el.copyFeedback.textContent = message;
    el.copyFeedback.classList.add('is-visible');
    if (copyTimer) {
      clearTimeout(copyTimer);
    }
    copyTimer = setTimeout(function () {
      el.copyFeedback.classList.remove('is-visible');
    }, 1400);
  }

  function copyResult() {
    var text = el.result.textContent.trim();
    if (!text || state.error) {
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(function () {
          showCopyToast('Copied');
        })
        .catch(function () {
          showCopyToast('Copy failed');
        });
    } else {
      showCopyToast('Copied');
    }
  }

  function flashKeyElement(selector) {
    var target = document.querySelector(selector);
    if (!target) {
      return;
    }
    target.classList.add('is-pressed');
    setTimeout(function () {
      target.classList.remove('is-pressed');
    }, 110);
  }

  function handleAction(btn) {
    var action = btn.dataset.action;
    var value = btn.dataset.value;

    switch (action) {
      case 'digit':
        inputDigit(value);
        break;
      case 'decimal':
        inputDecimal();
        break;
      case 'operator':
        inputOperator(value);
        break;
      case 'func':
        inputFunction(value);
        break;
      case 'constant':
        inputConstant(value);
        break;
      case 'paren':
        inputParen(value);
        break;
      case 'percent':
        inputPercent();
        break;
      case 'negate':
        toggleNegate();
        break;
      case 'backspace':
        handleBackspace();
        break;
      case 'clear':
        handleClear();
        break;
      case 'equals':
        evaluateExpression();
        break;
      case 'toggle-angle':
        state.angleMode = state.angleMode === 'deg' ? 'rad' : 'deg';
        render();
        break;
      default:
        break;
    }
  }

  document.querySelectorAll('.key').forEach(function (btn) {
    btn.addEventListener('click', function () {
      handleAction(btn);
    });
  });

  el.modeStandard.addEventListener('click', function () {
    state.mode = 'standard';
    render();
  });

  el.modeScientific.addEventListener('click', function () {
    state.mode = 'scientific';
    render();
  });

  el.themeToggle.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  el.historyToggle.addEventListener('click', function () {
    state.historyOpen = !state.historyOpen;
    render();
  });

  el.historyClear.addEventListener('click', function () {
    state.history = [];
    saveHistory();
    render();
  });

  el.result.addEventListener('click', copyResult);

  document.addEventListener('keydown', function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    var key = event.key;

    if (/^[0-9]$/.test(key)) {
      inputDigit(key);
      flashKeyElement('[data-kbd="' + key + '"]');
    } else if (key === '.') {
      inputDecimal();
      flashKeyElement('[data-kbd="."]');
    } else if (key === '+') {
      inputOperator('+');
      flashKeyElement('[data-kbd="+"]');
    } else if (key === '-') {
      inputOperator('−');
      flashKeyElement('[data-kbd="-"]');
    } else if (key === '*') {
      inputOperator('×');
      flashKeyElement('[data-kbd="*"]');
    } else if (key === '/') {
      event.preventDefault();
      inputOperator('÷');
      flashKeyElement('[data-kbd="/"]');
    } else if (key === '^') {
      inputOperator('^');
    } else if (key === '%') {
      inputPercent();
      flashKeyElement('[data-kbd="%"]');
    } else if (key === '(' || key === ')') {
      inputParen(key);
    } else if (key === 'Enter' || key === '=') {
      event.preventDefault();
      evaluateExpression();
      flashKeyElement('[data-kbd="Enter"]');
    } else if (key === 'Backspace') {
      handleBackspace();
      flashKeyElement('[data-kbd="Backspace"]');
    } else if (key === 'Escape' || key === 'Delete') {
      handleClear();
      flashKeyElement('[data-kbd="Escape"]');
    } else if (key.toLowerCase() === 'h') {
      state.historyOpen = !state.historyOpen;
      render();
    } else if (key.toLowerCase() === 't') {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    }
  });

  applyTheme(loadTheme());
  render();
})();
