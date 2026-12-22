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

test('reset all data drops the cloud subjects and the newer reset wins the merge', () => {
  const cloud = { state: { subjects: [{ name: 'Math', code: 'M1', records: { d1: ['present'] } }, { name: 'Physics', records: {} }] }, settings: {} };
  const device = { state: { subjects: [], clearedAt: 1000 }, settings: {} };
  const merged = Core.mergeWorkspaces(device, cloud);
  assert.deepEqual(merged.state, { subjects: [], clearedAt: 1000 });

  // An older device still holding the deleted subjects must not bring them back.
  const stale = Core.mergeWorkspaces(cloud, { state: { subjects: [], clearedAt: 1000 }, settings: {} });
  assert.deepEqual(stale.state, { subjects: [], clearedAt: 1000 });

  // Subjects added after the reset still merge normally.
  const later = Core.mergeWorkspaces(
    { state: { subjects: [{ name: 'Math', records: {} }], clearedAt: 1000 }, settings: {} },
    { state: { subjects: [{ name: 'Chemistry', records: {} }], clearedAt: 1000 }, settings: {} },
  );
  assert.deepEqual(later.state.subjects.map(subject => subject.name).sort(), ['Chemistry', 'Math']);
  assert.equal(later.state.clearedAt, 1000);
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

test('cloud preferences round-trip allowlisted values and keep device-only preferences local', () => {
  const preferences = {
    ui: 'glass', skeuTone: 'light', glass: 42, colorMode: 'custom', accent: 'blue',
    customColor: '#123abc', fontStyle: 'serif', wallpaperOpacity: 70,
    reminderEnabled: true, reminderTime: '07:30', reminderDefaultsV2: true,
    weeklyTimetable: [{ day: 2, subject: 'Physics' }],
    homeCards: { safe: { label: 'My safe courses', enabled: false }, subjects: { enabled: false } },
    glyphEnabled: false, glyphMotionEnabled: false, homeWidgets: ['trend', 'mix'],
    homeWidgetsEnabled: true,
    glyph: { preset: 'custom', color: '#7aa2ff', customPattern: [0, 199], text: 'AB', textStyle: 'outline' },
    wallpaper: 'data:image/png;base64,private', timetablePhoto: 'data:image/png;base64,private',
  };
  const cloud = Core.cloudSettings(preferences);
  assert.deepEqual(cloud.weeklyTimetable, [{ day: 2, subject: 'Physics' }]);
  assert.equal(cloud.ui, 'glass');
  assert.equal(cloud.reminderTime, '07:30');
  assert.equal('wallpaper' in cloud, false);
  assert.equal('timetablePhoto' in cloud, false);
  assert.equal(cloud.homeCards.subjects.enabled, true);
  assert.equal(cloud.homeCards.safe.label, 'My safe courses');
  assert.equal(cloud.homeCards.subjects.enabled, true);
  assert.equal(cloud.glyphEnabled, false);
  assert.equal(cloud.glyphMotionEnabled, false);
  assert.deepEqual(cloud.homeWidgets, ['trend', 'mix']);
  assert.deepEqual(cloud.glyph.customPattern, [0, 199]);
});

test('cloud preference migration preserves local reminders missing from older cloud settings', () => {
  const merged = Core.mergeWorkspaces(
    { state: { subjects: [] }, settings: {
      ui: 'matte', reminderEnabled: true, reminderTime: '08:15',
      homeWidgets: ['activity'], glyphEnabled: false,
    } },
    { state: { subjects: [] }, settings: { weeklyTimetable: [] } },
  );
  assert.equal(merged.settings.ui, 'matte');
  assert.equal(merged.settings.reminderEnabled, true);
  assert.equal(merged.settings.reminderTime, '08:15');
  assert.deepEqual(merged.settings.homeWidgets, ['activity']);
  assert.equal(merged.settings.glyphEnabled, false);
});

test('cloud preferences normalize malformed and out-of-range values before syncing', () => {
  const cloud = Core.cloudSettings({
    ui: 'unknown', glass: 150, wallpaperOpacity: -10, colorMode: 'invalid',
    customColor: 'not-a-color', reminderTime: '25:99',
    weeklyTimetable: [{ day: 7, subject: 'Invalid' }, { day: 1, subject: '   ' }],
    homeWidgets: ['unknown-widget', 'trend'], glyph: {
      preset: 'invalid', color: 'rgb(0,0,0)', customPattern: [-1, 200, 3.2, 199],
      text: 'X'.repeat(100), textStyle: 'unknown',
    },
  });
  assert.equal(cloud.ui, 'skeu');
  assert.equal(cloud.glass, 100);
  assert.equal(cloud.wallpaperOpacity, 0);
  assert.equal(cloud.colorMode, 'preset');
  assert.equal(cloud.customColor, '#ff6e6e');
  assert.equal(cloud.reminderTime, '19:00');
  assert.deepEqual(cloud.weeklyTimetable, []);
  assert.deepEqual(cloud.homeWidgets, ['trend']);
  assert.equal(cloud.glyph.preset, 'streak');
  assert.deepEqual(cloud.glyph.customPattern, [199]);
  assert.equal(cloud.glyph.text.length, 60);
  assert.equal(cloud.glyph.textStyle, 'block');
});

test('auth state monitor recovers after timeout, stays timed out without a callback, and clears on normal refresh', () => {
  const timers = [];
  const scheduler = {
    setTimeout(callback, delay) {
      const timer = { callback, delay, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimeout(timer) { timer.cleared = true; },
  };

  let timedOut = 0, authenticated = [];
  const recovered = Core.createAuthStateCallback(user => authenticated.push(user), () => timedOut++, 8000, scheduler);
  timers[0].callback();
  assert.equal(timedOut, 1);
  recovered({ uid: 'recovered' });
  assert.deepEqual(authenticated, [{ uid: 'recovered' }]);

  const persistent = Core.createAuthStateCallback(() => {}, () => timedOut++, 8000, scheduler);
  timers[1].callback();
  assert.equal(timedOut, 2);

  const normal = Core.createAuthStateCallback(user => authenticated.push(user), () => timedOut++, 8000, scheduler);
  normal({ uid: 'normal' });
  timers[2].callback();
  assert.equal(timers[2].cleared, true);
  assert.equal(timedOut, 2);
  assert.deepEqual(authenticated[1], { uid: 'normal' });
});

test('account deletion re-authenticates first and reports retryable partial completion', async () => {
  const calls = [];
  await Core.deleteAccountData({
    reauthenticate: async () => calls.push('reauth-success'),
    deleteWorkspace: async () => calls.push('workspace-success'),
    deleteAccount: async () => calls.push('account-success'),
  });
  assert.deepEqual(calls, ['reauth-success', 'workspace-success', 'account-success']);

  calls.length = 0;
  await assert.rejects(() => Core.deleteAccountData({
    reauthenticate: async () => { calls.push('reauth'); throw new Error('reauth failed'); },
    deleteWorkspace: async () => calls.push('workspace'),
    deleteAccount: async () => calls.push('account'),
  }), /reauth failed/);
  assert.deepEqual(calls, ['reauth']);

  calls.length = 0;
  await assert.rejects(() => Core.deleteAccountData({
    reauthenticate: async () => calls.push('reauth'),
    deleteWorkspace: async () => calls.push('workspace'),
    deleteAccount: async () => { calls.push('account'); throw new Error('offline'); },
  }), error => error.code === 'classmark/partial-account-deletion' && /retry/.test(error.message));
  assert.deepEqual(calls, ['reauth', 'workspace', 'account']);

  calls.length = 0;
  let accountAttempts = 0;
  const retry = () => Core.deleteAccountData({
    reauthenticate: async () => calls.push('reauth'),
    deleteWorkspace: async () => calls.push('workspace'),
    deleteAccount: async () => {
      calls.push('account');
      if (accountAttempts++ === 0) throw new Error('offline');
    },
  });
  await assert.rejects(retry(), { code: 'classmark/partial-account-deletion' });
  await retry();
  assert.deepEqual(calls, ['reauth', 'workspace', 'account', 'reauth', 'workspace', 'account']);
});

test('guidance matches exact integer arithmetic for every target', () => {
  for (let target = 1; target <= 99; target++) for (let total = 1; total <= 60; total++) for (let present = 0; present <= total; present++) {
    const { n, safe } = Core.bunkInfo({ target, basePresent: present, baseTotal: total, records: {} });
    if (safe) assert.ok(present * 100 >= target * (total + n) && present * 100 < target * (total + n + 1));
    else assert.ok((present + n) * 100 >= target * (total + n) && (present + n - 1) * 100 < target * (total + n - 1));
  }
});
