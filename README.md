# Calibre Calculator

A responsive standard and scientific calculator built with vanilla HTML, CSS, and JavaScript — no build tools or external dependencies required.

## Features

- **Standard & Scientific modes**: Toggle between a focused standard keypad and scientific functions (`sin`, `cos`, `tan`, `ln`, `log`, `√`, `xʸ`, `π`, `e`, parentheses) with `DEG`/`RAD` switching.
- **Safe expression parser**: Recursive-descent evaluator (`calculator-engine.js`) with operator precedence, implicit multiplication, percentages, factorials, and floating-point precision cleanup — zero `eval()`.
- **Live preview & history**: Real-time expression preview, persistent calculation history (`localStorage`) with click-to-recall, and one-click copy on the result display.
- **Dark & Light themes**: Industrial matte graphite dark theme and warm alabaster light theme.
- **Full keyboard support**: Digits, `.`, `+`, `-`, `*`, `/`, `^`, `%`, `(`, `)`, `Enter`/`=`, `Backspace`, `Escape`/`Delete`, `H` (history), and `T` (theme).

## Running Locally

Open `index.html` directly in any browser, or serve the folder locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Running Tests

Requires Node.js 18+:

```bash
node --test
```

## Project Structure

- `index.html` — Semantic layout and accessible keypad controls
- `index.css` — Design tokens, tactile button styling, and responsive dark/light themes
- `calculator-engine.js` — Pure expression tokenizer, parser, evaluator, and formatter
- `app.js` — UI state, keyboard bindings, copy feedback, and history persistence
- `test/calculator-engine.test.js` — Unit tests covering arithmetic, precedence, scientific functions, and edge cases
