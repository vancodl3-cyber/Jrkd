// Cloudflare Pages용 (index.html 옆에 그대로 올리기)
// /api/rt?url=... 는 DeckShop·RoyaleTrack 페이지를 대신 읽어 주고, 나머지는 index.html 등 정적 파일
const OK = /^https:\/\/(www\.deckshop\.pro|royaletrack\.com)\//;
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/rt") {
      const u = url.searchParams.get("url");
      const h = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" };
      if (!u || !OK.test(u)) return new Response("bad url", { status: 400, headers: h });
      try {
        const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "Accept-Language": "ko-KR,ko;q=0.9" } });
        return new Response(await r.text(), { status: r.status, headers: h });
      } catch (e) { return new Response("fetch fail", { status: 502, headers: h }); }
    }
    return env.ASSETS.fetch(request);
  },
};
