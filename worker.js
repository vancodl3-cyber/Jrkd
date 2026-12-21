// 충돌 왕족 전부 무작위 - 통합 중계 서버 (Cloudflare Worker: jrkd)
//  /yt/start?handle=@아이디   → 그 채널 생방송의 채팅 시작 정보
//  /yt/poll?cont=..&k=..&v=.. → 새 슈퍼챗 목록 + 다음 cont
//  /battle?tag=..             → 클로 최근 전투 (Secret CR_TOKEN 있을 때만)
//  /?url=...                  → DeckShop·RoyaleTrack 페이지 대신 읽기
const H = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...H, "Content-Type": "application/json; charset=utf-8" } });
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const YH = { "User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9", "Cookie": "CONSENT=YES+cb; SOCS=CAI" };
const OK = /^https:\/\/(www\.deckshop\.pro|royaletrack\.com)\//;

const pick = (s, re) => { const m = s.match(re); return m ? m[1] : null; };
function contOf(obj) {
  const c = obj && obj[0];
  if (!c) return null;
  const d = c.invalidationContinuationData || c.timedContinuationData || c.reloadContinuationData || c.liveChatReplayContinuationData;
  return d ? { cont: d.continuation, wait: d.timeoutMs || 3000 } : null;
}
const txt = (r) => (r && (r.simpleText || (r.runs || []).map((x) => x.text).join(""))) || "";

async function ytStart(handle) {
  const h = handle.startsWith("@") ? handle : "@" + handle;
  const live = await (await fetch("https://www.youtube.com/" + encodeURIComponent(h) + "/live", { headers: YH })).text();
  const vid = pick(live, /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) ||
              pick(live, /"liveStreamabilityRenderer":\{"videoId":"([\w-]{11})"/);
  const isLive = /"isLive":true|"isLiveNow":true|"isLiveContent":true/.test(live);
  if (!vid || !isLive) return { error: "생방송 없음" };
  const chat = await (await fetch("https://www.youtube.com/live_chat?is_popout=1&v=" + vid, { headers: YH })).text();
  const k = pick(chat, /"INNERTUBE_API_KEY":"([^"]+)"/);
  const v = pick(chat, /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) || pick(chat, /"clientVersion":"([^"]+)"/);
  const cont = pick(chat, /"continuation":"([^"]+)"/);
  if (!k || !cont) return { error: "채팅 못 찾음" };
  return { video: vid, k, v, cont };
}

async function ytPoll(cont, k, v) {
  const r = await fetch("https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?prettyPrint=false&key=" + encodeURIComponent(k), {
    method: "POST",
    headers: { ...YH, "Content-Type": "application/json" },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: v || "2.20241201.00.00", hl: "ko", gl: "KR" } }, continuation: cont }),
  });
  if (!r.ok) return { error: "youtube " + r.status };
  const j = await r.json();
  const lc = j.continuationContents && j.continuationContents.liveChatContinuation;
  if (!lc) return { error: "방송 끝남" };
  const nx = contOf(lc.continuations) || { cont, wait: 5000 };
  const items = [];
  for (const a of lc.actions || []) {
    const it = a.addChatItemAction && a.addChatItemAction.item;
    const p = it && (it.liveChatPaidMessageRenderer || it.liveChatPaidStickerRenderer);
    if (!p) continue;
    const raw = txt(p.purchaseAmountText);
    const cur = /₩|KRW|원/.test(raw) ? "KRW" : raw.replace(/[\d.,\s]/g, "") || "?";
    const amt = Number(raw.replace(/[^\d.]/g, "")) || 0;
    items.push({ id: p.id, name: txt(p.authorName), amt, cur, raw, at: Math.floor(Number(p.timestampUsec || 0) / 1000) });
  }
  return { cont: nx.cont, wait: Math.max(1500, Math.min(nx.wait, 10000)), items };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const q = (n) => url.searchParams.get(n) || "";
    try {
      if (url.pathname === "/yt/start") return json(await ytStart(q("handle")));
      if (url.pathname === "/yt/poll") return json(await ytPoll(q("cont"), q("k"), q("v")));
      if (url.pathname === "/battle") {
        const tag = q("tag").replace(/[^0-9a-z]/gi, "").toUpperCase();
        if (!tag || !env.CR_TOKEN) return json({ error: "no token" }, 400);
        const r = await fetch("https://proxy.royaleapi.dev/v1/players/%23" + tag + "/battlelog", { headers: { Authorization: "Bearer " + env.CR_TOKEN } });
        if (!r.ok) return json({ error: "공식API " + r.status }, 502);
        const b = (await r.json())[0]; if (!b) return json({ error: "기록 없음" }, 404);
        const me = (b.team || []).find((p) => p.tag === "#" + tag) || (b.team || [])[0] || {}, op = (b.opponent || [])[0] || {};
        const t = String(b.battleTime || "").replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d).*$/, "$1-$2-$3T$4:$5:$6Z");
        return json({ key: Math.floor(Date.parse(t) / 1000) || 0, my: me.crowns | 0, op: op.crowns | 0, win: (me.crowns | 0) > (op.crowns | 0) });
      }
      const u = q("url");
      if (!u && env.ASSETS) return env.ASSETS.fetch(request);   // 게임 화면(index.html)도 같이 올렸을 때
      if (!u || !OK.test(u)) return new Response("bad url", { status: 400, headers: H });
      const r = await fetch(u, { headers: { "User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9" } });
      return new Response(await r.text(), { status: r.status, headers: { ...H, "Content-Type": "text/html; charset=utf-8" } });
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },
};
