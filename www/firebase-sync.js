import { initializeApp, getApps } from 'firebase/app';
import './workspace-core.js';
import { initializeAppCheck, CustomProvider, ReCaptchaEnterpriseProvider, getToken } from 'firebase/app-check';
import { Capacitor } from '@capacitor/core';
import { FirebaseAppCheck } from '@capacitor-firebase/app-check';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signInWithPopup, signInWithCredential, GoogleAuthProvider,
  signInWithPhoneNumber, RecaptchaVerifier, signOut, deleteUser,
  EmailAuthProvider, PhoneAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup,
} from 'firebase/auth';
import {
  getFirestore, doc, getDoc, setDoc, onSnapshot, serverTimestamp, deleteDoc,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBfP1R4D0_5S-6q3FpWldHn7AtyrHuPADo',
  authDomain: 'attended-9480d.firebaseapp.com',
  projectId: 'attended-9480d',
  storageBucket: 'attended-9480d.firebasestorage.app',
  messagingSenderId: '10955156934',
  appId: '1:10955156934:web:9d36c43faa03b4405116c7',
  measurementId: 'G-KGCJPNLG92',
};
const Core = globalThis.ClassmarkCore;

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const appCheckConfig = window.CLASSMARK_APPCHECK_CONFIG || {};
let appCheck = null;
const appCheckReady = (async () => {
  if (Capacitor.isNativePlatform()) {
    await FirebaseAppCheck.initialize({
      debug: appCheckConfig.debug === true,
      isTokenAutoRefreshEnabled: true,
    });
    const provider = new CustomProvider({
      getToken: async () => {
        const result = await FirebaseAppCheck.getToken();
        return { token: result.token, expireTimeMillis: result.expireTimeMillis, issuedAtTimeMillis: Date.now() };
      },
    });
    appCheck = initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } else if (appCheckConfig.siteKey) {
    if (appCheckConfig.debug === true) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckConfig.siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } else {
    console.warn('[Classmark App Check] Missing APPCHECK_SITE_KEY; web requests are not attested.');
  }
  return appCheck;
})().catch(error => {
  console.error('[Classmark App Check] Initialization failed:', error);
  return null;
});
const auth = getAuth(app);
// The Enterprise database is named. Realtime listeners let signed-in devices
// see changes without polling.
const db = getFirestore(app, 'classmark-data');
const domCache = new Map();
const $ = (id) => {
  let node = domCache.get(id);
  if (node === undefined) {
    node = document.getElementById(id) || null;
    if (node) domCache.set(id, node);
  }
  return node;
};
let activeUser = null;
let stopWorkspaceListener = null;
let pendingPhoneConfirmation = null;
let recaptcha = null;
let lastCloudSignature = '';
let saveTimer = null;
let applyingRemote = false;

function showStatus(message, signedIn = !!activeUser) {
  const state = $('cloudSyncState'), dot = $('cloudAuthDot');
  const signedOut = $('cloudSignedOut'), signedInEl = $('cloudSignedIn');
  if (state) state.textContent = message;
  if (dot) dot.classList.toggle('on', signedIn);
  if (signedOut) signedOut.style.display = signedIn ? 'none' : 'block';
  if (signedInEl) signedInEl.style.display = signedIn ? 'block' : 'none';
}

function errorText(error) {
  return Core.authError(error, typeof location === 'undefined' ? 'this website' : location.hostname || 'this website');
}

function localWorkspace() {
  return { state: window.classmarkApp.getState(), settings: window.classmarkApp.getSettings() };
}

const cloudSettings = Core.cloudSettings;

function signature(value) {
  return JSON.stringify({ state: value.state, settings: cloudSettings(value.settings) });
}

const mergeWorkspaces = Core.mergeWorkspaces;

function cloudRef(uid = activeUser?.uid) {
  return doc(db, 'users', uid, 'sync', 'workspace');
}

function resetRecaptcha() {
  try { recaptcha?.clear(); } catch {}
  recaptcha = null;
}

// Returns true only when the cloud write finished. Callers that must know the
// cloud copy changed ("Reset all data") use this result.
async function writeWorkspace() {
  saveTimer = null;
  if (!activeUser || applyingRemote) return false;
  const workspace = localWorkspace();
  const payload = { state: workspace.state, settings: cloudSettings(workspace.settings) };
  // payload.settings is already normalized by cloudSettings, so build the signature directly.
  const nextSignature = JSON.stringify(payload);
  if (nextSignature === lastCloudSignature) return true;
  lastCloudSignature = nextSignature;
  showStatus('Syncing…');
  try {
    await setDoc(cloudRef(), {
      schemaVersion: 1,
      state: payload.state,
      settings: payload.settings,
      updatedAt: serverTimestamp(),
    });
    showStatus('Synced');
    return true;
  } catch (error) {
    console.error('[Classmark cloud sync]', error);
    lastCloudSignature = '';
    showStatus('Sync paused · data stays on this device');
    return false;
  }
}

function scheduleWrite() {
  if (!activeUser || applyingRemote) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeWorkspace, 650);
}

// "Reset all data" must remove the subjects from the cloud document too, not
// only from this device. The reset writes at once instead of waiting for the
// debounce, so a reload or another device cannot read the old subjects first.
// When the write fails the subjects stay in the cloud, so say that out loud
// instead of letting the "All data cleared" toast imply a full reset.
async function clearCloudWorkspace() {
  if (!activeUser) return false;
  clearTimeout(saveTimer);
  saveTimer = null;
  lastCloudSignature = '';
  const written = await writeWorkspace();
  if (!written) {
    window.classmarkApp.notify('Cleared on this device, but the cloud copy was not updated. Check your connection and press Reset again.');
  }
  return written;
}

async function startWorkspaceSync(user) {
  const ref = cloudRef(user.uid);
  showStatus('Loading cloud data…');
  const initial = await getDoc(ref);
  const current = localWorkspace();
  if (!initial.exists()) {
    lastCloudSignature = '';
    showStatus('Saving this device…');
    await writeWorkspace();
  } else {
    const cloud = initial.data();
    const remote = { state: cloud.state || { subjects: [] }, settings: cloud.settings || {} };
    const merged = mergeWorkspaces(current, remote);
    lastCloudSignature = signature(remote);
    // Always clear the guard: if it stayed true, every later save would return
    // early and the device would stop syncing for the rest of the session.
    applyingRemote = true;
    try {
      window.classmarkApp.replaceWorkspace(merged.state, merged.settings);
    } finally {
      applyingRemote = false;
    }
    const mergedSignature = signature(merged);
    if (mergedSignature !== lastCloudSignature) await writeWorkspace();
    else showStatus('Synced');
  }
  stopWorkspaceListener?.();
  stopWorkspaceListener = onSnapshot(ref, snapshot => {
    if (!snapshot.exists() || snapshot.metadata.hasPendingWrites) return;
    const data = snapshot.data();
    const remote = { state: data.state || { subjects: [] }, settings: data.settings || {} };
    const remoteSignature = signature(remote);
    if (remoteSignature === lastCloudSignature) return;
    lastCloudSignature = remoteSignature;
    // A server acknowledgement can arrive after a local mark has already
    // rendered, especially when the user swipes twice quickly. Replacing
    // local state with that snapshot makes the mark appear to undo itself.
    // Merge live snapshots just like the initial load so local marks are not
    // discarded by a stale or parallel-device update. A pending local save is
    // not a reason to skip: the merge keeps local marks, and the pending write
    // saves the merged result.
    const merged = mergeWorkspaces(localWorkspace(), remote);
    applyingRemote = true;
    try {
      window.classmarkApp.replaceWorkspace(merged.state, merged.settings);
    } finally {
      applyingRemote = false;
    }
    showStatus('Synced');
  }, error => {
    console.error('[Classmark cloud listener]', error);
    showStatus('Sync paused · data stays on this device');
  });
}

function runAuth(task) {
  return Promise.resolve().then(task).catch(error => {
    console.error('[Classmark sign-in]', error);
    window.classmarkApp.notify(errorText(error));
  });
}

function initAuthControls() {
  const platform = window.Capacitor?.getPlatform?.();
  const isNative = Boolean(window.Capacitor?.isNativePlatform?.() || platform === 'android' || platform === 'ios');
  const isAndroid = platform === 'android';
  async function nativeGoogleCredential() {
    await GoogleAuth.initialize({
      clientId: '10955156934-1grht2e5b18us57d0gquj9titnfbcgu7.apps.googleusercontent.com',
      scopes: ['profile', 'email'],
      grantOfflineAccess: true,
    });
    const result = await GoogleAuth.signIn();
    const idToken = result?.authentication?.idToken || result?.idToken;
    if (!idToken) throw new Error('Google did not return an ID token.');
    return GoogleAuthProvider.credential(idToken);
  }
  async function reauthenticateForDeletion(user) {
    const providers = user.providerData.map(provider => provider.providerId);
    if (providers.includes('password')) {
      const password = window.prompt('Enter your password to confirm account deletion.');
      if (!password) throw new Error('Account deletion canceled.');
      if (!user.email) throw new Error('This account does not have an email address for password re-authentication.');
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      return;
    }
    if (providers.includes('google.com')) {
      if (isAndroid) await reauthenticateWithCredential(user, await nativeGoogleCredential());
      else await reauthenticateWithPopup(user, new GoogleAuthProvider());
      return;
    }
    if (providers.includes('phone') && user.phoneNumber) {
      if (!recaptcha) recaptcha = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'normal' });
      try {
        const confirmation = await signInWithPhoneNumber(auth, user.phoneNumber, recaptcha);
        const code = window.prompt('Enter the verification code sent to your phone.');
        if (!code) throw new Error('Account deletion canceled.');
        await reauthenticateWithCredential(user, PhoneAuthProvider.credential(confirmation.verificationId, code.trim()));
      } finally {
        resetRecaptcha();
      }
      return;
    }
    throw new Error('This sign-in method cannot be re-authenticated here. Sign in again before deleting your account.');
  }
  if (isNative && !isAndroid && $('cloudGoogleBtn')) $('cloudGoogleBtn').style.display = 'none';
  $('cloudSignInBtn').onclick = () => runAuth(() => signInWithEmailAndPassword(auth, $('cloudEmail').value.trim(), $('cloudPassword').value));
  $('cloudCreateBtn').onclick = () => runAuth(() => createUserWithEmailAndPassword(auth, $('cloudEmail').value.trim(), $('cloudPassword').value));
  const submitAuthFromKeyboard = event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    $('cloudSignInBtn').click();
  };
  $('cloudEmail').addEventListener('keydown', submitAuthFromKeyboard);
  $('cloudPassword').addEventListener('keydown', submitAuthFromKeyboard);
  $('cloudGoogleBtn').onclick = () => runAuth(async () => {
    if (isAndroid) {
      return signInWithCredential(auth, await nativeGoogleCredential());
    }
    return signInWithPopup(auth, new GoogleAuthProvider());
  });
  $('cloudPhoneSendBtn').onclick = () => runAuth(async () => {
    const number = $('cloudPhone').value.trim();
    if (!number) throw Object.assign(new Error('Enter your phone number with its country code.'), { code: 'auth/missing-phone-number' });
    $('phoneAuthDetails').open = true;
    if (!recaptcha) recaptcha = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'normal' });
    try {
      pendingPhoneConfirmation = await signInWithPhoneNumber(auth, number, recaptcha);
    } catch (error) {
      resetRecaptcha();
      throw error;
    }
    $('cloudPhoneCodeRow').style.display = 'grid';
    window.classmarkApp.notify('Verification code sent. Check your SMS.');
  });
  $('cloudPhoneVerifyBtn').onclick = () => runAuth(async () => {
    if (!pendingPhoneConfirmation) throw new Error('Tap “Send SMS code” first.');
    const code = $('cloudPhoneCode').value.trim();
    if (!code) throw Object.assign(new Error('Enter the SMS verification code.'), { code: 'auth/invalid-verification-code' });
    await pendingPhoneConfirmation.confirm(code);
    pendingPhoneConfirmation = null;
    resetRecaptcha();
  });
  $('cloudSignOutBtn').onclick = () => runAuth(async () => {
    clearTimeout(saveTimer); saveTimer = null;
    await Promise.race([writeWorkspace(), new Promise(resolve => setTimeout(resolve, 3000))]);
    await signOut(auth);
  });
  $('cloudDeleteBtn').onclick = () => runAuth(async () => {
    if (!activeUser) throw new Error('Sign in to delete your account.');
    const confirmed = window.confirm('Delete your Classmark account and synced attendance data? This cannot be undone.');
    if (!confirmed) return;
    clearTimeout(saveTimer); saveTimer = null;
    const user = activeUser;
    await Core.deleteAccountData({
      reauthenticate: () => reauthenticateForDeletion(user),
      deleteWorkspace: () => deleteDoc(cloudRef(user.uid)),
      deleteAccount: () => deleteUser(user),
    });
    window.classmarkApp.notify('Your account and synced workspace were deleted.');
  });
}

initAuthControls();
window.classmarkCloudSync = { schedule: scheduleWrite, clear: clearCloudWorkspace };
window.classmarkGetIdToken = async () => {
  if (!activeUser) throw new Error('Sign in to use Gemini features.');
  return activeUser.getIdToken();
};
window.classmarkGetAppCheckToken = async () => {
  const instance = await appCheckReady;
  if (!instance) throw new Error('App Check is not configured for this installation.');
  return (await getToken(instance)).token;
};
// Keep the startup screen visible briefly so the app opens with a consistent,
// calm transition even when Firebase resolves immediately from cached auth.
const startupSplash = new Promise(resolve => setTimeout(resolve, 2000));
window.setClassmarkAuthGate?.('loading');
const handleAuthState = async user => {
  stopWorkspaceListener?.();
  stopWorkspaceListener = null;
  activeUser = user;
  if (!user) {
    resetRecaptcha();
    pendingPhoneConfirmation = null;
    lastCloudSignature = '';
    showStatus('Signed out', false);
    await startupSplash;
    window.setClassmarkAuthGate?.('signedOut');
    if ($('cloudUserLabel')) $('cloudUserLabel').textContent = '';
    return;
  }
  window.setClassmarkAuthGate?.('loading');
  if ($('cloudUserLabel')) $('cloudUserLabel').textContent = user.email || user.phoneNumber || user.displayName || 'Signed-in account';
  showStatus('Connecting…');
  try { await appCheckReady; await startWorkspaceSync(user); }
  catch (error) {
    console.error('[Classmark cloud connect]', error);
    showStatus('Sync unavailable · data stays on this device');
  }
  startupSplash.then(() => window.setClassmarkAuthGate?.('signedIn'));
};
const handleAuthTimeout = () => {
  console.error('[Classmark auth] Firebase authentication did not respond');
  showStatus('Offline · sign-in unavailable', false);
  startupSplash.then(() => {
    window.setClassmarkAuthGate?.('signedOut');
    const error = $('authGateError');
    if (error) error.textContent = 'Could not reach Firebase. Check your connection, then try signing in again.';
  });
};
onAuthStateChanged(auth, Core.createAuthStateCallback(handleAuthState, handleAuthTimeout, 8000));

window.addEventListener('online', () => {
  if (!activeUser) return;
  startWorkspaceSync(activeUser).catch(error => {
    console.error('[Classmark cloud reconnect]', error);
    showStatus('Sync unavailable · data stays on this device');
  });
});
