/* The only file that talks to Firebase. Loaded the first time it is needed, so Grow without an account never waits for it.
   Everything a person has sits under users/<their id>/r, and the database rules let nobody else in. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { Send } from './syncLogic';
import { googleIn, googleOut, POPUP } from './google';

// These only name the project; they are not secrets
const CONFIG = { apiKey: 'AIzaSyCWuUGbiyK1TOPkKp9ox8NVB7RE6ZmMr8M', authDomain: 'grow-79b67.firebaseapp.com', projectId: 'grow-79b67', storageBucket: 'grow-79b67.firebasestorage.app', messagingSenderId: '619848294336', appId: '1:619848294336:web:ef1e1f40fdad88ab35b225' };
// Automatic checks use a pretend Firebase on the same computer and a pretend person (never set in a real build)
const TEST = process.env.EXPO_PUBLIC_SYNC_TEST;

export type Person = { uid: string; email: string };
export type Incoming = { docs: { doc: string; f: Record<string, unknown> }[]; until: number; live: boolean; removed: string[] };

async function open() {
  const [app, A, S] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const a = app.initializeApp(TEST ? { ...CONFIG, projectId: 'demo-grow' } : CONFIG);
  const auth = Platform.OS === 'web'
    ? A.initializeAuth(a, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence], popupRedirectResolver: A.browserPopupRedirectResolver })
    : A.initializeAuth(a, { persistence: (A as any).getReactNativePersistence(AsyncStorage) });
  const db = S.getFirestore(a);
  if (TEST) { A.connectAuthEmulator(auth, `http://${TEST}:9099`, { disableWarnings: true }); S.connectFirestoreEmulator(db, TEST, 8080); }
  await auth.authStateReady();
  return { A, S, auth, db };
}
let ready: ReturnType<typeof open> | undefined;
export const load = () => (ready ||= open().catch((e) => { ready = undefined; throw e; }));

const person = (u: { uid: string; email: string | null } | null): Person | null => (u ? { uid: u.uid, email: u.email || '' } : null);

// The Google window. Null when the person closes it.
async function credential() {
  const { A, auth } = await load();
  if (TEST) return A.signInWithCredential(auth, A.GoogleAuthProvider.credential(JSON.stringify({ sub: 'tester', email: 'tester@example.com', email_verified: true })));
  if (POPUP) { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return A.signInWithPopup(auth, p); }
  const token = await googleIn();
  return token ? A.signInWithCredential(auth, A.GoogleAuthProvider.credential(token)) : null;
}
const CLOSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
export async function signIn(): Promise<Person | null> {
  try { return person((await credential())?.user || null); } catch (e: any) { if (CLOSED.includes(e?.code)) return null; throw e; }
}
export async function signOut() { const { A, auth } = await load(); await A.signOut(auth); await googleOut(); }
export async function onPerson(fn: (p: Person | null) => void) { const { A, auth } = await load(); return A.onAuthStateChanged(auth, (u) => fn(person(u))); }
// False when the account no longer exists. No internet counts as still there.
export async function stillThere() {
  const { auth } = await load();
  try { await auth.currentUser?.reload(); return !!auth.currentUser; } catch (e: any) { return !['auth/user-not-found', 'auth/user-token-expired', 'auth/user-disabled'].includes(e?.code); }
}

const recs = async (uid: string) => { const { S, db } = await load(); return S.collection(db, 'users', uid, 'r'); };
// Calls back with everything newer than `since`, then with each change as it happens
export async function listen(uid: string, since: number, fn: (x: Incoming) => void, failed: (e: any) => void) {
  const { S } = await load(), all = await recs(uid);
  return S.onSnapshot(S.query(all, S.where('u', '>', S.Timestamp.fromMillis(since)), S.orderBy('u')), { includeMetadataChanges: true }, (snap) => {
    let until = 0; const docs: Incoming['docs'] = [], removed: string[] = [];
    snap.docChanges().forEach((c) => {
      if (c.type === 'removed') { removed.push(c.doc.id); return; }
      if (c.doc.metadata.hasPendingWrites) return;
      const d = c.doc.data(); until = Math.max(until, d.u?.toMillis?.() || 0);
      docs.push({ doc: c.doc.id, f: d.f && typeof d.f === 'object' ? d.f : {} });
    });
    fn({ docs, until, live: !snap.metadata.fromCache, removed });
  }, failed);
}
export async function send(uid: string, l: Send[]) {
  const { S, db } = await load(), all = await recs(uid);
  for (let i = 0; i < l.length; i += 400) {
    const b = S.writeBatch(db);
    for (const { doc, f } of l.slice(i, i + 400)) b.set(S.doc(all, doc), { u: S.serverTimestamp(), f }, { merge: true });
    await b.commit();
  }
}
// Phones don't tell Firebase that the internet is back: ask it to try again now
export async function retry() { const { S, db } = await load(); await S.disableNetwork(db); await S.enableNetwork(db); }

// Google asks who you are again. Another account is refused (auth/user-mismatch) and the one signed in stays. False when the window was closed.
async function confirm(): Promise<boolean> {
  const { A, auth } = await load(), u = auth.currentUser!;
  try {
    if (POPUP && !TEST) { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await A.reauthenticateWithPopup(u, p); return true; }
    const token = TEST ? JSON.stringify({ sub: 'tester', email: 'tester@example.com', email_verified: true }) : await googleIn();
    if (!token) return false;
    await A.reauthenticateWithCredential(u, A.GoogleAuthProvider.credential(token)); return true;
  } catch (e: any) { if (CLOSED.includes(e?.code)) return false; throw e; }
}
// Deletes everything online, then the account itself. Google asks who you are again when the sign-in is old.
// False when that window was closed, and then nothing is deleted. `starting` runs right before the first record goes.
export async function deleteAccount(uid: string, starting: () => Promise<unknown>): Promise<boolean> {
  const { S, auth, db } = await load();
  if (auth.currentUser?.uid !== uid) throw new Error('signed out');
  const at = Date.parse(auth.currentUser.metadata.lastSignInTime || '') || 0;
  if (Date.now() - at > 180e3) { try { if (!(await confirm())) return false; } catch (e: any) { if (e?.code === 'auth/user-mismatch') await googleOut(); throw e; } }
  const all = (await S.getDocsFromServer(await recs(uid))).docs;
  await starting();
  for (let i = 0; i < all.length; i += 400) { const b = S.writeBatch(db); all.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
  await auth.currentUser.delete();
  await googleOut();
  return true;
}
