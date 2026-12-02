import { SLOT_MIN } from "./sale";
import { asYmd, slotTime, type Store } from "./store";

const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, "");
/** RFC 5545 folding: 75 octets per line, never inside a UTF-8 character. */
function fold(line: string) {
  const out: string[] = [];
  let cur = "", n = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  return [...out, cur].join("\r\n ");
}

/** Display name only — skip phone numbers, URLs, and generic method labels. */
function who(c: { contact?: string; contactMethod?: string }) {
  const n = (c.contact || "").trim();
  if (!n || c.contactMethod === "phone" || n === "LINE" || n === "ジモティー") return "";
  if (/^https?:\/\//i.test(n) || /^[\d+\-()\s]{8,}$/.test(n)) return "";
  return n;
}

/** Booked (予約済) pickups only. No phone or contact details. Times are JST (UTC+9, no DST). */
export function pickups(s: Store) {
  const name = (id: string) => s.items.find((i) => i.id === id)?.name || "";
  return s.claims.flatMap((c) => {
    const day = asYmd(c.day), slot = slotTime(c.slot);
    if (c.status !== "booked" || !day || !slot) return [];
    const start = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8), +slot.slice(0, 2) - 9, +slot.slice(3));
    const names = c.itemIds.map((id) => name(id) || "無題");
    const buyer = who(c);
    return [{
      id: c.id, start, end: start + SLOT_MIN * 60000,
      title: buyer ? `${buyer} · ${names.length}点` : names.length ? `${names.length}点` : "引き取り",
      location: c.spotName || "",
      description: [...names, c.spotName, c.spotMapsUrl].filter(Boolean).join("\n"),
    }];
  });
}

export function shopIcs(s: Store, now = new Date()): string {
  const rows = pickups(s).flatMap((p) => [
    "BEGIN:VEVENT", `UID:${p.id}@sayonara.tokyo`, `DTSTAMP:${utc(now.getTime())}`, `LAST-MODIFIED:${utc(now.getTime())}`,
    `DTSTART:${utc(p.start)}`, `DTEND:${utc(p.end)}`,
    `SUMMARY:${esc(p.title)}`,
    ...(p.location ? [`LOCATION:${esc(p.location)}`] : []),
    `DESCRIPTION:${esc(p.description)}`,
    "END:VEVENT",
  ]);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sayonara.tokyo//pickups//JA", "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:サヨナラ 引き取り予定", "X-WR-TIMEZONE:Asia/Tokyo", ...rows, "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
}
