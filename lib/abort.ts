/** AbortSignal.timeout — Safari < 16 / older Chromium / LINE WebView (2021-era). */
export function abortAfter(ms: number): AbortSignal {
  const any = AbortSignal as typeof AbortSignal & { timeout?: (n: number) => AbortSignal };
  if (typeof any.timeout === "function") return any.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}
