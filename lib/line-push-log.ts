/** Server-only: create-once log so a comment (or other event) is pushed at most once. */
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { serverDb } from "./fb-server";

/**
 * Returns true if this caller should send the push.
 * Missing rules / network: fail open (may duplicate) so the owner still hears.
 */
export async function claimPushOnce(key: string): Promise<boolean> {
  const id = (key || "").trim();
  if (!id || id.length < 16 || id.length > 80) return true;
  try {
    const db = await serverDb();
    const ref = doc(db, "linePushLog", id);
    if ((await getDoc(ref)).exists()) return false;
    await setDoc(ref, { at: serverTimestamp() });
    return true;
  } catch {
    try {
      const db = await serverDb();
      if ((await getDoc(doc(db, "linePushLog", id))).exists()) return false;
    } catch { /* ignore */ }
    return true;
  }
}
