import { doc, getDoc } from "firebase/firestore";
import { shopIcs } from "@/lib/cal";
import { serverDb, shopStore } from "@/lib/fb-server";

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
    return new Response(shopIcs(await shopStore(db, shop)), {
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
