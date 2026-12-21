// Netlify용: /api/rt?url=...
const OK = /^https:\/\/(www\.deckshop\.pro|royaletrack\.com)\//;
export default async (request) => {
  const u = new URL(request.url).searchParams.get("url");
  const h = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" };
  if (!u || !OK.test(u)) return new Response("bad url", { status: 400, headers: h });
  try {
    const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "ko-KR,ko;q=0.9" } });
    return new Response(await r.text(), { status: r.status, headers: h });
  } catch (e) { return new Response("fetch fail", { status: 502, headers: h }); }
};
export const config = { path: "/api/rt" };
