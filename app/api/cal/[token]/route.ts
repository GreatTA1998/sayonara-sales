import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { shopIcs } from "@/lib/cal";
import { serverDb } from "@/lib/fb-server";
import { storeFromDocs } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Private per-shop iCalendar feed. The token is the secret (calFeeds/{token} → shopId); wrong token = 404. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, "");
  const none = new Response("Not found", { status: 404 });
  if (!/^[0-9a-f]{32}$/.test(token)) return none;
  try {
    const db = await serverDb();
    const feed = await getDoc(doc(db, "calFeeds", token));
    if (!feed.exists()) return none;
    const shop = String(feed.data().shopId);
    const [items, claims] = await Promise.all(["items", "claims"].map((c) => getDocs(collection(db, "shops", shop, c))));
    const rows = (q: typeof items) => q.docs.map((d) => ({ id: d.id, data: d.data() }));
    return new Response(shopIcs(storeFromDocs({}, rows(items), rows(claims))), {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "cache-control": "private, max-age=300",
        "x-robots-tag": "noindex",
      },
    });
  } catch {
    return new Response("Unavailable", { status: 503 });
  }
}
