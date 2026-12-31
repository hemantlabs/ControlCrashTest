# Contributing to ControlCrashTest

The most useful contribution is an error pattern or control that the test does not have yet.

## Suggest one

Use the [feedback form](https://github.com/hemantlabs/ControlCrashTest/issues/new?template=feedback.yml). Describe the genuine entry, the changed entry and the control that should notice. A challenge link shows your exact control set. Issues are public, so use invented data only. Never share real invoices, account numbers or screenshots.

Patterns stay at the level of ordinary audit textbooks. They exist to test controls, not to explain how to avoid them.

## Change the code

1. Fork the project and create a branch from `main`. The app is one HTML file. Rules and calculations live in the `engine` script, the page in the script after it.
2. For a control, add it to the end of `CONTROLS` and define it again in `scripts/verify.py` without copying the JavaScript. Existing challenge links store one character for each control, so a new control needs a new link version.
3. For a pattern, add it to `PATTERNS` with at least one variation that is hard to catch.
4. Run `node --test test.cjs` with Node.js 24 or newer, then `python3 scripts/verify.py`. If example scores change, update the README and `scripts/browser-smoke.py`.
5. For interface changes, try the page offline with a keyboard and in a narrow window.
6. Open a small pull request that says what changes for someone using the test.
