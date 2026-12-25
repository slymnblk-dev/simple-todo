// Phone: Google's own "choose an account" window (web: google.web.ts)
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';

export const POPUP = false;
let set = false;
export async function googleIn(): Promise<string | null> {
  if (!set) { GoogleSignin.configure({ webClientId: '619848294336-2filjsrl2j4vgscvd6slh1img0gs5isi.apps.googleusercontent.com' }); set = true; }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const r = await GoogleSignin.signIn();
    if (r.type !== 'success') return null;
    if (!r.data.idToken) throw new Error('no token');
    return r.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return null;
    throw e;
  }
}
// So the next sign-in asks which account again
export async function googleOut() { try { await GoogleSignin.signOut(); } catch (e) {} }
