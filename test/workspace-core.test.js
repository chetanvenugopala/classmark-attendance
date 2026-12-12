const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../www/workspace-core');

test('attendance totals and rounded percentage include historical and dated marks', () => {
  const subject = { basePresent: 7, baseTotal: 10, records: { '2026-12-01': ['present', 'absent', 'present'] } };
  assert.deepEqual(Core.totals(subject), { present: 9, total: 13 });
  assert.equal(Core.calcPct(subject), 69);
  assert.equal(Core.calcPct({ records: {} }), null);
});

test('guidance calculates safe skips and classes needed at the target boundary', () => {
  assert.equal(Core.bunkInfo({ target: 75, basePresent: 9, baseTotal: 10, records: {} }).n, 2);
  assert.deepEqual(Core.bunkInfo({ target: 75, basePresent: 6, baseTotal: 10, records: {} }), {
    has: true, safe: false, n: 6, msg: 'attend 6 more in a row',
  });
  assert.deepEqual(Core.bunkInfo({ target: 75, records: {} }), { has: false });
});

test('cloud merge unions marks and subjects, keeps cloud conflicts, and deduplicates timetable entries', () => {
  const local = { state: { subjects: [
    { name: 'Math', code: 'M1', target: 70, basePresent: 4, baseTotal: 5, records: { d1: ['present', 'absent'], d2: ['present'] } },
    { name: 'Physics', records: {} },
  ] }, settings: { weeklyTimetable: [{ day: 1, subject: 'Math' }] } };
  const remote = { state: { subjects: [
    { name: 'Mathematics', code: 'm1', target: 80, basePresent: 3, baseTotal: 4, records: { d1: ['absent'], d3: ['absent'] } },
  ] }, settings: { reminderTime: '08:30', weeklyTimetable: [{ day: 1, subject: ' math ' }] } };
  const merged = Core.mergeWorkspaces(local, remote);
  assert.equal(merged.state.subjects.length, 2);
  const math = merged.state.subjects.find(subject => subject.code === 'm1');
  assert.equal(math.target, 80);
  assert.deepEqual(math.records, { d1: ['present', 'absent'], d2: ['present'], d3: ['absent'] });
  assert.equal(merged.settings.reminderTime, '08:30');
  assert.equal(merged.settings.weeklyTimetable.length, 1);
  assert.equal(merged.settings.weeklyTimetable[0].subject, 'Math');
});

test('local attendance import reads tabular counts, derives absent count, and rejects invalid rows', () => {
  const rows = Core.parseAttendance('Course Code\tCourse Name\tPresent Count\tTotal Count\nCS101\tAlgorithms\t8\t10\nCS102 (P)\tNetworks\t0\t0');
  assert.deepEqual(rows, [{ name: 'Algorithms', code: 'CS101', present: 8, absent: 2, total: 10, appName: null }]);
});

test('authentication errors map Firebase codes to user-facing messages', () => {
  assert.match(Core.authError({ code: 'auth/unauthorized-domain' }, 'localhost'), /localhost/);
  assert.equal(Core.authError({ code: 'auth/invalid-credential' }), 'Email or password is incorrect.');
  assert.equal(Core.authError({ message: 'offline' }), 'offline');
});

test('reminder cancellation recognizes only plausible Classmark date IDs', () => {
  assert.equal(Core.isReminderNotificationId(200000 + 1205), true);
  assert.equal(Core.isReminderNotificationId(200000 + 1332), false);
  assert.equal(Core.isReminderNotificationId(199999), false);
});

test('cloud merge caps subjects at 100 and weeklyTimetable at 200', () => {
  const localSubjects = Array.from({ length: 70 }, (_, i) => ({ name: `L${i}`, records: {} }));
  const remoteSubjects = Array.from({ length: 70 }, (_, i) => ({ name: `R${i}`, records: {} }));
  const localTable = Array.from({ length: 150 }, (_, i) => ({ day: i % 7, subject: `L${i}` }));
  const remoteTable = Array.from({ length: 150 }, (_, i) => ({ day: i % 7, subject: `R${i}` }));
  const merged = Core.mergeWorkspaces(
    { state: { subjects: localSubjects }, settings: { weeklyTimetable: localTable } },
    { state: { subjects: remoteSubjects }, settings: { weeklyTimetable: remoteTable } },
  );
  assert.equal(merged.state.subjects.length, 100);
  assert.equal(merged.settings.weeklyTimetable.length, 200);
});
