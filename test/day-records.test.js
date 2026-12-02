const test = require('node:test');
const assert = require('node:assert/strict');
const DayRecords = require('../www/day-records');

test('editing and removing one repeated mark preserves the rest of the date', () => {
  const records = ['present', 'absent', 'present'];
  DayRecords.set(records, 1, 'present');
  assert.deepEqual(records, ['present', 'present', 'present']);
  DayRecords.remove(records, 1);
  assert.deepEqual(records, ['present', 'present']);
});

test('adding a mark after repeated marks preserves the existing date records', () => {
  const records = ['present', 'absent'];
  DayRecords.add(records, 'absent');
  assert.deepEqual(records, ['present', 'absent', 'absent']);
});

test('clearing a date removes every mark', () => {
  const records = ['present', 'absent', 'present'];
  assert.deepEqual(DayRecords.clear(records), []);
});
