/* =====================================================================
 * 유튜브 실시간 예배·영상 목록 — Supabase Edge Function 'youtube'
 *   { }            누구나 → 지금 라이브 중인지, 예정된 라이브가 있는지
 *   { all: true }  누구나 → 위 내용 + 채널의 공개 영상 전체
 *
 * Edge Functions → Secrets 에 YOUTUBE_API_KEY 를 넣어야 동작합니다. (README ⑨)
 * 유튜브에는 하루 사용량이 있어서, 결과를 youtube_cache 에 저장해 두고 모두가 나눠 씁니다.
 * 앱을 연 사람이 아무리 많아도 유튜브에는 라이브 1분에 한 번, 전체 목록 30분에 한 번만 물어봅니다.
 * 배포할 때 "Verify JWT" 는 꺼 주세요. (공개 영상 정보만 돌려줍니다)
 * ===================================================================== */
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const HANDLE = Deno.env.get("YOUTUBE_CHANNEL") || "@인투처치";
const KEY = Deno.env.get("YOUTUBE_API_KEY") || "";
const API = "https://www.googleapis.com/youtube/v3/";
const MIN = 60, HOUR = 3600;
const RETRY = 45;        // 초: 한 명이 새로 받는 동안(또는 실패한 뒤) 다른 요청이 또 묻지 않는 시간
const LIVE_OK = 5 * MIN; // 이보다 오래된 정보로는 '라이브 중'이라고 하지 않음
const MAX_PAGES = 60;    // 전체 목록 상한 (50개씩 3,000개)

// 새 방식 키(JSON 목록)가 있으면 그것을, 없으면 예전 키를 사용
function secretKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (k) return k;
  } catch { /* 예전 키로 */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

// deno-lint-ignore no-explicit-any
type Any = any;
type Row = { data: Any; fetched_at: string | null };
class Fail extends Error {
  constructor(public status: number, message: string, public code = "") { super(message); }
}
function ok(res: Any) { if (res.error) throw res.error; return res.data; }
const age = (t: string | null) => t ? (Date.now() - new Date(t).getTime()) / 1000 : Infinity;

async function yt(path: string, params: Record<string, string>): Promise<Any> {
  // 키는 주소가 아니라 헤더로 보냄 (기록에 남지 않게)
  const res = await fetch(API + path + "?" + new URLSearchParams(params), {
    headers: { "X-goog-api-key": KEY }, signal: AbortSignal.timeout(10000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(`유튜브 ${path} ${res.status} ${body.error?.errors?.[0]?.reason || body.error?.status || ""}`), { status: res.status });
  return body;
}

// 저장해 둔 것이 ttl(초)보다 새것이면 그대로, 아니면 한 요청만 새로 받아 저장
async function cached(db: Any, id: string, ttl: number, load: () => Promise<Any>): Promise<Row> {
  const read = async (): Promise<Row | null> => ok(await db.from("youtube_cache").select("data, fetched_at").eq("id", id).maybeSingle());
  let row = await read();
  if (row?.data && age(row.fetched_at) < ttl) return row;
  if (!row) ok(await db.from("youtube_cache").upsert({ id }, { onConflict: "id", ignoreDuplicates: true }));

  const now = new Date();
  const mine = ok(await db.from("youtube_cache").update({ tried_at: now.toISOString() })
    .eq("id", id).lt("tried_at", new Date(now.getTime() - RETRY * 1000).toISOString()).select("id"));
  if (mine.length) {
    try {
      const fresh = { data: await load(), fetched_at: new Date().toISOString() };
      ok(await db.from("youtube_cache").update(fresh).eq("id", id));
      return fresh;
    } catch (e) {
      console.error((e as Error).message);
      if (row?.data) return row; // 유튜브가 잠깐 안 되면 저장해 둔 것으로
      throw new Fail(502, "유튜브에서 영상을 가져오지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }
  // 다른 요청이 처음으로 받는 중이면 잠깐 기다림
  for (let i = 0; !row?.data && i < 8; i++) { await new Promise((r) => setTimeout(r, 600)); row = await read(); }
  if (!row?.data) throw new Fail(503, "영상을 불러오는 중이에요. 잠시 후 다시 열어 주세요.");
  return row;
}

async function loadChannel() {
  const c = (await yt("channels", { part: "snippet,contentDetails", forHandle: HANDLE })).items?.[0];
  if (!c) throw new Error("채널을 찾을 수 없음: " + HANDLE);
  return { id: c.id, title: c.snippet.title, uploads: c.contentDetails.relatedPlaylists.uploads };
}

function seconds(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || "");
  return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
}

function shape(v: Any): Any | null {
  const s = v.snippet, l = v.liveStreamingDetails || {}, t = s.thumbnails || {}, st = v.status || {};
  const state = l.actualEndTime ? "none" : s.liveBroadcastContent; // none · live · upcoming
  if (st.privacyStatus !== "public" || (state === "none" && st.uploadStatus !== "processed")) return null;
  // 시작하지 않고 지나간 예약 방송은 뺌
  if (state === "upcoming" && !(age(l.scheduledStartTime || null) < 6 * HOUR)) return null;
  return {
    id: v.id, title: s.title, state,
    at: l.actualStartTime || (state === "upcoming" ? l.scheduledStartTime : s.publishedAt),
    sec: seconds(v.contentDetails?.duration),
    embed: st.embeddable !== false,
    thumb: (t.medium || t.high || t.default)?.url || "",
    cover: (t.maxres || t.standard || t.high || t.medium)?.url || "",
  };
}

async function loadPage(uploads: string, pageToken: string) {
  let list;
  try {
    list = await yt("playlistItems", { part: "contentDetails", playlistId: uploads, maxResults: "50", ...(pageToken ? { pageToken } : {}) });
  } catch (e) {
    if ((e as Any).status === 404) return { videos: [], next: "" }; // 올린 영상이 하나도 없는 채널
    throw e;
  }
  const ids = (list.items || []).map((x: Any) => x.contentDetails.videoId);
  if (!ids.length) return { videos: [], next: "" };
  const found = (await yt("videos", { part: "snippet,contentDetails,status,liveStreamingDetails", id: ids.join(",") })).items || [];
  const byId = new Map(found.map((v: Any) => [v.id, v]));
  return { videos: ids.map((id: string) => byId.get(id)).filter(Boolean).map(shape).filter(Boolean), next: list.nextPageToken || "" };
}

async function loadAll(uploads: string) {
  const all: Any[] = [];
  let next = "";
  for (let i = 0; i < MAX_PAGES; i++) {
    const p = await loadPage(uploads, next);
    all.push(...p.videos);
    if (!(next = p.next)) break;
  }
  return all;
}

async function answer(db: Any, wantAll: boolean) {
  const ch = (await cached(db, "channel:" + HANDLE, 7 * 24 * HOUR, loadChannel)).data;
  const [recent, all] = await Promise.all([
    cached(db, "recent:" + ch.id, MIN, async () => (await loadPage(ch.uploads, "")).videos),
    wantAll ? cached(db, "all:" + ch.id, 30 * MIN, () => loadAll(ch.uploads)) : null,
  ]);
  const sure = age(recent.fetched_at) < LIVE_OK;
  const soon = recent.data.filter((v: Any) => v.state === "upcoming").sort((a: Any, b: Any) => a.at < b.at ? -1 : 1);
  const out: Any = {
    channel: { title: ch.title, url: "https://www.youtube.com/channel/" + ch.id },
    live: sure ? recent.data.find((v: Any) => v.state === "live") || null : null,
    next: soon[0] || null,
  };
  if (all) {
    // 방금 올라온 영상과 바뀐 라이브 상태를 전체 목록 앞쪽에 반영
    const top = new Set(recent.data.map((v: Any) => v.id));
    out.videos = recent.data.concat(all.data.filter((v: Any) => !top.has(v.id)));
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": req.headers.get("Access-Control-Request-Headers") || "authorization, x-client-info, apikey, content-type",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const q = await req.json().catch(() => ({}));
    if (!KEY) throw new Fail(503, "유튜브 연결을 준비하고 있어요.", "no_key");
    const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    return json(await answer(db, q?.all === true));
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message, code: e.code }, e.status);
    console.error(e);
    return json({ error: "영상을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." }, 500);
  }
});
