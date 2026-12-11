const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync(require.resolve('../www/index.html'), 'utf8');
const swipe = source.slice(source.indexOf('function attachSwipe('), source.indexOf('/* ---------- Add subject modal ---------- */'));

test('vertical continuation invalidates a previously horizontal swipe', () => {
  assert.match(swipe, /if\(Math\.abs\(dy\) > Math\.abs\(dx\)\)\{[\s\S]*horizontalValid = false; dx = 0;/);
  assert.match(swipe, /if\(!dragging \|\| !horizontalValid\) return;/);
});

test('release only marks attendance for a valid horizontal swipe', () => {
  assert.match(swipe, /if\(horizontalValid && dx > 90\)\{ addMark\(id,'present'\); \} else if\(horizontalValid && dx < -90\)\{ addMark\(id,'absent'\); \}/);
});
