(function (root) {
  const allowedSettings = [
    'ui', 'skeuTone', 'glass', 'colorMode', 'accent', 'customColor', 'fontStyle',
    'wallpaperOpacity', 'reminderEnabled', 'reminderTime', 'reminderDefaultsV2', 'weeklyTimetable',
  ];

  function totals(subject) {
    const values = Object.values(subject?.records || {}).flat();
    return {
      present: values.filter(value => value === 'present').length + (subject?.basePresent || 0),
      total: values.length + (subject?.baseTotal || 0),
    };
  }
  function calcPct(subject) {
    const result = totals(subject);
    return result.total > 0 ? Math.round(result.present / result.total * 100) : null;
  }
  function bunkInfo(subject) {
    const { present, total } = totals(subject);
    const target = Math.min(99, Math.max(1, Number(subject?.target) || 75));
    const fraction = target / 100;
    if (total <= 0 || present < 0 || total < present) return { has: false };
    if (present / total >= fraction) {
      const n = Math.max(0, Math.floor(present / fraction - total));
      return { has: true, safe: true, n, msg: n === 0 ? 'no room to skip right now' : `can skip ${n} more` };
    }
    const n = Math.max(1, Math.ceil((fraction * total - present) / (1 - fraction)));
    return { has: true, safe: false, n, msg: `attend ${n} more in a row` };
  }
  function cloudSettings(settings = {}) {
    const result = {};
    allowedSettings.forEach(key => { if (Object.prototype.hasOwnProperty.call(settings, key)) result[key] = settings[key]; });
    result.weeklyTimetable = Array.isArray(result.weeklyTimetable)
      ? result.weeklyTimetable.filter(x => x && Number.isInteger(Number(x.day)) && Number(x.day) >= 0 && Number(x.day) <= 6 && typeof x.subject === 'string')
        .slice(0, 200).map(x => ({ day: Number(x.day), subject: x.subject.slice(0, 120) })) : [];
    result.reminderEnabled = result.reminderEnabled === true;
    result.reminderTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(result.reminderTime || '')) ? String(result.reminderTime) : '19:00';
    return result;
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
  function mergeWorkspaces(local, remote) {
    const localSubjects = Array.isArray(local?.state?.subjects) ? local.state.subjects : [];
    const remoteSubjects = Array.isArray(remote?.state?.subjects) ? remote.state.subjects : [];
    const byKey = new Map();
    [...remoteSubjects, ...localSubjects].forEach(subject => {
      if (!subject || typeof subject.name !== 'string') return;
      const key = subjectKey(subject), previous = byKey.get(key);
      if (!previous) { byKey.set(key, clone(subject)); return; }
      const first = clone(previous), remoteSubject = remoteSubjects.find(x => subjectKey(x) === key) || first;
      const useSecondBaseline = Number(subject.baseTotal || 0) > Number(first.baseTotal || 0);
      byKey.set(key, { ...first, ...remoteSubject, records: mergeRecords(first.records, subject.records),
        basePresent: useSecondBaseline ? Number(subject.basePresent || 0) : Number(first.basePresent || 0),
        baseTotal: useSecondBaseline ? Number(subject.baseTotal || 0) : Number(first.baseTotal || 0) });
    });
    const cloudPrefs = cloudSettings(remote?.settings || {}), localPrefs = cloudSettings(local?.settings || {});
    const settings = { ...localPrefs, ...cloudPrefs };
    const seen = new Set();
    settings.weeklyTimetable = [...localPrefs.weeklyTimetable, ...cloudPrefs.weeklyTimetable].filter(item => {
      const key = `${item.day}:${item.subject.trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 200);
    return { state: { subjects: [...byKey.values()].slice(0, 100) }, settings };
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
    return messages[code] || error?.message || 'Firebase could not complete that request.';
  }
  function isReminderNotificationId(id) {
    const code = Number(id) - 200000;
    if (!Number.isInteger(code) || code < 0 || code > 991231) return false;
    const month = Math.floor(code / 100) % 100, day = code % 100;
    return month >= 1 && month <= 12 && day >= 1 && day <= 31;
  }
  const api = { totals, calcPct, bunkInfo, cloudSettings, mergeRecords, mergeWorkspaces, parseAttendance, authError, isReminderNotificationId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ClassmarkCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
