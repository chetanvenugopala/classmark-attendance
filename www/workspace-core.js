(function (root) {
  const allowedSettings = [
    'ui', 'skeuTone', 'glass', 'colorMode', 'accent', 'customColor', 'fontStyle',
    'wallpaperOpacity', 'reminderEnabled', 'reminderTime', 'reminderDefaultsV2', 'weeklyTimetable',
    'homeCards', 'glyphEnabled', 'glyphMotionEnabled', 'homeWidgets', 'homeWidgetsEnabled', 'glyph',
  ];
  const homeCards = { overall: 'Overall', subjects: 'Subjects', safe: 'Safe subjects', glyph: 'Glyph' };
  const homeWidgetIds = ['trend', 'activity', 'mix', 'target', 'streak', 'subjects', 'recent', 'safe', 'needs', 'goal'];
  const glyphPresets = [
    'streak', 'heart', 'star', 'smile', 'wave', 'checker', 'blinkBot', 'scanBot', 'waveBot',
    'pulseBot', 'ghost', 'equalizer', 'orbit', 'cat', 'rocket', 'fish', 'ufo', 'alien',
    'bat', 'heartbeat', 'bounce', 'rain', 'spinner', 'ripple', 'dna', 'clockHands', 'text', 'custom',
  ];
  const glyphColors = ['accent', '#7aa2ff', '#ba78ff', '#6edc96', '#ff9f5a', '#ff78aa', '#ff6e6e', '#5ad1d1'];
  const glyphPresetSet = new Set(glyphPresets), glyphColorSet = new Set(glyphColors), homeWidgetIdSet = new Set(homeWidgetIds);
  const settingChoices = {
    ui: ['skeu', 'glass', 'matte', 'normal'],
    skeuTone: ['light', 'dark'],
    colorMode: ['preset', 'custom', 'wallpaper'],
    accent: ['red', 'blue', 'purple', 'green', 'orange', 'pink'],
    fontStyle: ['default', 'rounded', 'handwritten', 'serif', 'squared'],
  };
  const settingChoiceSets = Object.fromEntries(Object.entries(settingChoices).map(([key, choices]) => [key, new Set(choices)]));

  function totals(subject) {
    let present = 0, total = 0;
    const records = subject?.records;
    if (records) {
      const dates = Object.keys(records);
      for (let i = 0; i < dates.length; i++) {
        const marks = records[dates[i]];
        if (!Array.isArray(marks)) {
          total++;
          if (marks === 'present') present++;
          continue;
        }
        for (let j = 0; j < marks.length; j++) {
          if (!(j in marks)) continue;
          total++;
          if (marks[j] === 'present') present++;
        }
      }
    }
    return {
      present: present + (subject?.basePresent || 0),
      total: total + (subject?.baseTotal || 0),
    };
  }
  function calcPct(subject) {
    const result = totals(subject);
    return result.total > 0 ? Math.round(result.present / result.total * 100) : null;
  }
  function bunkInfo(subject) {
    const { present, total } = totals(subject);
    const target = Math.min(99, Math.max(1, Number(subject?.target) || 75));
    if (total <= 0 || present < 0 || total < present) return { has: false };
    const surplus = present * 100 - target * total;
    if (surplus >= 0) {
      const n = Math.floor(surplus / target);
      return { has: true, safe: true, n, msg: n === 0 ? 'no room to skip right now' : `can skip ${n} more` };
    }
    const n = Math.ceil(-surplus / (100 - target));
    return { has: true, safe: false, n, msg: `attend ${n} more in a row` };
  }
  function cloudSettings(settings = {}) {
    const result = {};
    allowedSettings.forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(settings, key)) return;
      const value = settings[key];
      if (settingChoices[key]) {
        result[key] = settingChoiceSets[key].has(value) ? value : settingChoices[key][0];
      } else if (key === 'glass' || key === 'wallpaperOpacity') {
        const number = Number(value);
        result[key] = Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : (key === 'glass' ? 55 : 100);
      } else if (key === 'customColor') {
        result[key] = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : '#ff6e6e';
      } else if (key === 'reminderDefaultsV2') {
        result[key] = value === true;
      } else if (key === 'weeklyTimetable' || key === 'reminderTime') {
        result[key] = value;
      } else if (key === 'reminderEnabled') {
        result[key] = value === true;
      } else if (key === 'glyphEnabled' || key === 'glyphMotionEnabled' || key === 'homeWidgetsEnabled') {
        result[key] = value !== false;
      } else if (key === 'homeWidgets') {
        result[key] = Array.isArray(value) ? [...new Set(value.filter(id => homeWidgetIdSet.has(id)))].slice(0, 10) : [];
      } else if (key === 'homeCards') {
        const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        result[key] = Object.fromEntries(Object.entries(homeCards).map(([id, label]) => {
          const card = source[id] && typeof source[id] === 'object' && !Array.isArray(source[id]) ? source[id] : {};
          return [id, {
            label: typeof card.label === 'string' && card.label.trim() ? card.label.trim().slice(0, 60) : label,
            enabled: id === 'overall' || id === 'subjects' || card.enabled !== false,
          }];
        }));
      } else if (key === 'glyph') {
        const glyph = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        const pattern = Array.isArray(glyph.customPattern)
          ? [...new Set(glyph.customPattern.filter(index => Number.isInteger(index) && index >= 0 && index < 200))].slice(0, 200)
          : [];
        result[key] = {
          preset: glyphPresetSet.has(glyph.preset) ? glyph.preset : 'streak',
          color: glyphColorSet.has(glyph.color) ? glyph.color : 'accent',
          customPattern: pattern,
          text: typeof glyph.text === 'string' ? glyph.text.slice(0, 60) : 'AB',
          textStyle: ['block', 'dot', 'outline'].includes(glyph.textStyle) ? glyph.textStyle : 'block',
        };
      }
    });
    result.weeklyTimetable = Array.isArray(result.weeklyTimetable)
      ? result.weeklyTimetable.filter(x => x && Number.isInteger(Number(x.day)) && Number(x.day) >= 0 && Number(x.day) <= 6 && typeof x.subject === 'string')
        .slice(0, 200).map(x => ({ day: Number(x.day), subject: x.subject.trim().slice(0, 120) })).filter(x => x.subject) : [];
    result.reminderEnabled = result.reminderEnabled === true;
    result.reminderTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(result.reminderTime || '')) ? String(result.reminderTime) : '19:00';
    return result;
  }
  function createAuthStateCallback(onAuthState, onTimeout, timeoutMs = 8000, timers = globalThis) {
    let resolved = false;
    const timer = timers.setTimeout(() => {
      if (!resolved) onTimeout();
    }, timeoutMs);
    return user => {
      if (!resolved) {
        resolved = true;
        timers.clearTimeout(timer);
      }
      return onAuthState(user);
    };
  }
  async function deleteAccountData({ reauthenticate, deleteWorkspace, deleteAccount }) {
    await reauthenticate();
    await deleteWorkspace();
    try {
      await deleteAccount();
    } catch (error) {
      const partial = new Error('Your synced workspace was deleted, but Firebase could not finish deleting the account. Sign in again and retry; deleting the workspace again is safe.');
      partial.code = 'classmark/partial-account-deletion';
      partial.cause = error;
      throw partial;
    }
  }
  function clone(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
  function subjectKey(subject) {
    const code = String(subject.code || '').trim().toLowerCase();
    return code ? `code:${code}` : `name:${String(subject.name || '').trim().toLowerCase()}`;
  }
  function mergeRecords(localRecords, remoteRecords) {
    const result = {};
    new Set([...Object.keys(localRecords || {}), ...Object.keys(remoteRecords || {})]).forEach(date => {
      const local = Array.isArray(localRecords?.[date]) ? localRecords[date] : [];
      const remote = Array.isArray(remoteRecords?.[date]) ? remoteRecords[date] : [];
      const marks = Array.from({ length: Math.max(local.length, remote.length) }, (_, i) => remote[i] ?? local[i])
        .filter(mark => mark === 'present' || mark === 'absent');
      if (marks.length) result[date] = marks;
    });
    return result;
  }
  function clearStamp(state) {
    const value = Number(state?.clearedAt);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  function mergeWorkspaces(local, remote) {
    const localCleared = clearStamp(local?.state), remoteCleared = clearStamp(remote?.state);
    // "Reset all data" drops every subject. A union merge would put stale copies
    // from the cloud (or another device) straight back, so the side with the
    // newest reset wins and the other side's older subjects are discarded.
    const localSubjects = localCleared >= remoteCleared && Array.isArray(local?.state?.subjects) ? local.state.subjects : [];
    const remoteSubjects = remoteCleared >= localCleared && Array.isArray(remote?.state?.subjects) ? remote.state.subjects : [];
    const remoteByKey = new Map();
    for (const subject of remoteSubjects) {
      const key = subjectKey(subject);
      if (!remoteByKey.has(key)) remoteByKey.set(key, subject);
    }
    const byKey = new Map();
    for (const subject of [...remoteSubjects, ...localSubjects]) {
      if (!subject || typeof subject.name !== 'string') continue;
      const key = subjectKey(subject), previous = byKey.get(key);
      if (!previous) { byKey.set(key, clone(subject)); continue; }
      const first = clone(previous), remoteSubject = remoteByKey.get(key) || first;
      const useSecondBaseline = Number(subject.baseTotal || 0) > Number(first.baseTotal || 0);
      byKey.set(key, { ...first, ...remoteSubject, records: mergeRecords(first.records, subject.records),
        basePresent: useSecondBaseline ? Number(subject.basePresent || 0) : Number(first.basePresent || 0),
        baseTotal: useSecondBaseline ? Number(subject.baseTotal || 0) : Number(first.baseTotal || 0) });
    }
    const remoteSettings = remote?.settings || {};
    const cloudPrefs = cloudSettings(remoteSettings), localPrefs = cloudSettings(local?.settings || {});
    const settings = { ...localPrefs, ...cloudPrefs };
    ['homeCards', 'glyphEnabled', 'glyphMotionEnabled', 'homeWidgets', 'homeWidgetsEnabled', 'glyph'].forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(remoteSettings, key)) settings[key] = localPrefs[key];
    });
    if (!Object.prototype.hasOwnProperty.call(remoteSettings, 'reminderEnabled')) settings.reminderEnabled = localPrefs.reminderEnabled;
    if (!Object.prototype.hasOwnProperty.call(remoteSettings, 'reminderTime')) settings.reminderTime = localPrefs.reminderTime;
    const seen = new Set();
    settings.weeklyTimetable = [...localPrefs.weeklyTimetable, ...cloudPrefs.weeklyTimetable].filter(item => {
      const key = `${item.day}:${item.subject.trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 200);
    const clearedAt = Math.max(localCleared, remoteCleared);
    return { state: { subjects: [...byKey.values()].slice(0, 100), ...(clearedAt ? { clearedAt } : {}) }, settings };
  }
  function parseAttendance(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean);
    const tidy = x => String(x || '').replace(/\s+/g, ' ').trim();
    const headerKey = x => tidy(x).toLowerCase().replace(/[^a-z0-9]/g, '');
    const finish = (code, name, present, absent) => {
      code = tidy(code); name = tidy(name); present = Number(present); absent = Number(absent);
      const total = present + absent;
      if (!name || !Number.isInteger(present) || !Number.isInteger(absent) || total <= 0 || present < 0 || absent < 0) return null;
      if (/\(\s*p\s*\)$/i.test(code) && !/\(\s*p\s*\)$/i.test(name)) name += ' (P)';
      return { name, code, present, absent, total, appName: null };
    };
    const headerAt = lines.findIndex(line => /(?:course\s*name|subject)/i.test(line) && /(?:present|attended)/i.test(line) && /(?:absent|total)/i.test(line));
    const items = [];
    if (headerAt >= 0 && lines[headerAt].includes('\t')) {
      const heads = lines[headerAt].split('\t').map(headerKey), find = keys => heads.findIndex(h => keys.includes(h));
      const codeI = find(['coursecode', 'subjectcode', 'code']), nameI = find(['coursename', 'subjectname', 'subject']);
      const presentI = find(['presentcount', 'attendedcount', 'classesattended', 'attendedclasses', 'present']);
      const absentI = find(['absentcount', 'classesabsent', 'absentclasses', 'absent']);
      const totalI = find(['totalcount', 'totalclasses', 'classesheld', 'total']);
      if (nameI >= 0 && presentI >= 0 && (absentI >= 0 || totalI >= 0)) for (const line of lines.slice(headerAt + 1)) {
        if (/^(?:support|powered by|sr\.?\s*no)/i.test(line)) continue;
        const cells = line.split('\t'), absent = absentI >= 0 ? cells[absentI] : Number(cells[totalI]) - Number(cells[presentI]);
        const item = finish(codeI >= 0 ? cells[codeI] : '', cells[nameI], cells[presentI], absent);
        if (item) items.push(item);
      }
    }
    if (!items.length) {
      const row = /^\s*(?:\d+\s+)?([A-Za-z0-9][A-Za-z0-9-]*(?:\s*\(P\))?)\s+(.+?)\s+(\d+)\s+(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s*$/i;
      for (const line of lines) { const match = line.match(row); if (match) { const item = finish(match[1], match[2], match[5], match[6]); if (item) items.push(item); } }
    }
    const seen = new Set();
    return items.filter(item => { const key = `${item.code}|${item.name}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  function authError(error, hostname = 'this website') {
    const code = error?.code || '', message = String(error?.message || '');
    if (code === 'auth/unauthorized-domain') return `Add ${hostname} to Firebase Authentication → Settings → Authorized domains, then reload this page.`;
    if (code === 'auth/operation-not-allowed' && /SMS unable to be sent until this region enabled/i.test(message)) return 'Phone sign-in is enabled, but Firebase is blocking SMS to this region. In Firebase Console → Authentication → Settings → SMS region policy, allow India (IN) and save.';
    const messages = {
      'auth/email-already-in-use':'That email already has an account. Sign in instead.', 'auth/invalid-email':'Enter a valid email address.',
      'auth/weak-password':'Use a password with at least 6 characters.', 'auth/invalid-credential':'Email or password is incorrect.',
      'auth/user-disabled':'This account has been disabled.', 'auth/operation-not-allowed':'This sign-in method is not enabled in Firebase Authentication yet.',
      'auth/popup-closed-by-user':'The Google sign-in window was closed.', 'auth/invalid-phone-number':'Enter the phone number with its country code, such as +91…',
      'auth/missing-phone-number':'Enter a phone number first.', 'auth/invalid-verification-code':'That SMS code is invalid or expired.',
      'auth/captcha-check-failed':'Complete the reCAPTCHA and try again.', 'auth/too-many-requests':'Too many attempts. Wait a little and try again.',
      'auth/requires-recent-login':'For security, sign in again before deleting your account.',
    };
    if (code === 'classmark/partial-account-deletion') return error.message;
    return messages[code] || error?.message || 'Firebase could not complete that request.';
  }
  function isReminderNotificationId(id) {
    const code = Number(id) - 200000;
    if (!Number.isInteger(code) || code < 0 || code > 991231) return false;
    const month = Math.floor(code / 100) % 100, day = code % 100;
    return month >= 1 && month <= 12 && day >= 1 && day <= 31;
  }
  const api = {
    totals, calcPct, bunkInfo, cloudSettings, createAuthStateCallback, deleteAccountData,
    mergeRecords, mergeWorkspaces, parseAttendance, authError, isReminderNotificationId,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ClassmarkCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
