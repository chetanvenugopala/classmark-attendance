const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const firebase = require('firebase/compat/app');
require('firebase/compat/firestore');

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('Firestore rules tests require the emulator; run npm run test:rules', { skip: true }, () => {});
} else {
  let environment;
  test.before(async () => {
    environment = await initializeTestEnvironment({
      projectId: 'demo-classmark',
      firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
    });
  });
  test.after(async () => environment?.cleanup());

  function workspace() {
    return {
      schemaVersion: 1,
      state: { subjects: [] },
      settings: {
        weeklyTimetable: [], reminderEnabled: false, reminderTime: '19:00',
        homeCards: {
          overall: { label: 'Overall', enabled: true },
          subjects: { label: 'Subjects', enabled: true },
          safe: { label: 'Safe subjects', enabled: true },
          glyph: { label: 'Glyph', enabled: true },
        },
        glyphEnabled: true, glyphMotionEnabled: true, homeWidgets: ['trend'],
        homeWidgetsEnabled: true,
        glyph: { preset: 'streak', color: 'accent', customPattern: [], text: 'AB', textStyle: 'block' },
      },
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
  }

  function workspaceRef(uid) {
    return environment.authenticatedContext(uid).firestore().doc(`users/${uid}/sync/workspace`);
  }

  test('allows a valid workspace and confines reads to its owner', async () => {
    const ref = workspaceRef('student-a');
    await assertSucceeds(ref.set(workspace()));
    await assertSucceeds(ref.get());

    const otherRef = environment.authenticatedContext('student-b').firestore().doc('users/student-a/sync/workspace');
    await assertFails(otherRef.get());
  });

  test('rejects malformed schemas, invalid settings, and unsupported workspace sizes on create and update', async () => {
    const ref = workspaceRef('student-c');

    await assertFails(ref.set({ ...workspace(), injected: true }));
    await assertFails(ref.set({
      ...workspace(),
      settings: { weeklyTimetable: [], reminderEnabled: false, reminderTime: '25:99' },
    }));
    await assertFails(ref.set({
      ...workspace(),
      settings: { ...workspace().settings, glass: 101 },
    }));
    await assertFails(ref.set({
      ...workspace(),
      state: { subjects: Array.from({ length: 101 }, () => ({})) },
    }));
    await assertFails(ref.set({
      ...workspace(),
      settings: { ...workspace().settings, homeWidgets: ['not-supported'] },
    }));

    await assertSucceeds(ref.set(workspace()));
    await assertFails(ref.set({
      ...workspace(),
      settings: { weeklyTimetable: [], reminderEnabled: false, reminderTime: '18:30', wallpaperOpacity: -1 },
    }));
  });

  test('rejects writes to another user workspace', async () => {
    const otherRef = environment.authenticatedContext('student-d').firestore().doc('users/student-e/sync/workspace');
    await assertFails(otherRef.set(workspace()));
  });
}
