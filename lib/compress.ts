/** Client-side resize + compress before upload (server sharp still finalizes). */
const MAX = 1600;
const QUALITY = 0.82;

const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", heic: "image/heic", heif: "image/heif", avif: "image/avif",
};

/** Camera/OS quirks: empty MIME, octet-stream, image/jpg — still treat as image. */
export function isImageFile(f: File) {
  const t = (f.type || "").toLowerCase();
  if (!t || t === "application/octet-stream") return true;
  if (t.startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i.test(f.name || "");
}

/** Ensure upload FormData has an image/* type (server rejects empty MIME). */
export function ensureImageFile(file: File): File {
  if (file.type.startsWith("image/")) return file;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const type = EXT_MIME[ext] || "image/jpeg";
  const name = file.name?.includes(".") ? file.name : `photo.${ext || "jpg"}`;
  return new File([file], name, { type, lastModified: file.lastModified });
}

function toBlob(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, q));
}

/** WebP, else JPEG. Safari has no canvas WebP encoder and silently returns a (huge) PNG, so check blob.type. */
export async function encodeCanvas(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const webp = await toBlob(canvas, "image/webp", QUALITY);
  return webp?.type === "image/webp" && webp.size > 0 ? webp : toBlob(canvas, "image/jpeg", QUALITY);
}

const done = new WeakSet<File>();

/** Long-edge ≤1600, WebP (else JPEG) @ 0.82. GIF passes through; an undecodable HEIC falls back to server sharp. */
export async function compressImage(file: File): Promise<File> {
  const f = ensureImageFile(file);
  if (done.has(f) || /gif/i.test(f.type)) return f;
  try {
    const src = await createImageBitmap(f); // Safari 15+; applies EXIF orientation
    const { width: w0, height: h0 } = src;
    const scale = Math.min(1, MAX / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(src, 0, 0, w, h); // null ctx throws → caught below
    src.close();
    const blob = await encodeCanvas(canvas);
    if (!blob || blob.size >= f.size) return f;
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const base = f.name.replace(/\.[^.]+$/, "") || "photo";
    const out = new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() });
    return done.add(out) && out;
  } catch {
    return f;
  }
}
