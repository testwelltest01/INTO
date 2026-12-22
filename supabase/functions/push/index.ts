/* =====================================================================
 * 휴대폰 알림(Web Push) 보내기 — Supabase Edge Function 'push'
 *   { action: 'key' }           누구나   → 알림을 켤 때 쓰는 공개키 (키가 없으면 처음 한 번 만듦)
 *   { action: 'send', id: 12 }  관리자만 → popups 12번 글을 알림을 켠 모든 기기로 보냄
 *   { action: 'remind', token } DB 예약 작업만 → 지금이 정해 둔 시각인 사람에게 기도 알림을 보냄
 *
 * 배포할 때 "Verify JWT" 는 꺼 주세요. (새 방식의 공개 키는 JWT 가 아니라서 켜 두면 막힙니다)
 * 관리자 확인은 아래에서 DB 의 is_admin() 으로 직접 합니다.
 * ===================================================================== */
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import webpush from "npm:web-push@3.6.7";

const SITE = Deno.env.get("SITE_URL") || "https://into-church-app.vercel.app";
const URL_ = Deno.env.get("SUPABASE_URL")!;
const PAGE = 1000;       // 한 번에 읽는 기기 수
const PARALLEL = 50;     // 동시에 보내는 수
const RESEND_GAP = 30;   // 초: 두 번 눌러 두 번 가는 것 방지

// 새 방식 키(JSON 목록)가 있으면 그것을, 없으면 예전 키를 사용
function apiKey(listName: string, legacyName: string): string {
  try {
    const k = JSON.parse(Deno.env.get(listName) || "{}").default;
    if (k) return k;
  } catch { /* 예전 키로 */ }
  return Deno.env.get(legacyName) || "";
}
const PUBLIC_KEY = apiKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const SECRET_KEY = apiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// deno-lint-ignore no-explicit-any
type Any = any;
class Fail extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function ok(res: Any) { if (res.error) throw res.error; return res.data; }

async function vapidKeys(db: Any): Promise<{ public_key: string; private_key: string }> {
  const read = async () => ok(await db.from("push_keys").select("public_key, private_key").eq("id", 1).maybeSingle());
  const have = await read();
  if (have) return have;
  const k = webpush.generateVAPIDKeys();
  // 동시에 두 번 불려도 먼저 저장된 한 쌍만 남음
  ok(await db.from("push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true }));
  return await read();
}

async function needAdmin(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth) throw new Fail(401, "로그인이 필요해요.");
  const asUser = createClient(URL_, PUBLIC_KEY, { ...noSession, global: { headers: { Authorization: auth } } });
  const { data, error } = await asUser.rpc("is_admin");
  if (error || data !== true) throw new Fail(403, "관리자만 알림을 보낼 수 있어요.");
}

// DB 예약 작업(pg_cron)이 부를 주소를 적어 둠. 암호(token)는 DB 가 만듦
async function rememberUrl(db: Any) {
  const { error } = await db.from("push_cron").upsert({ id: 1, url: URL_ + "/functions/v1/push" }, { onConflict: "id" });
  if (error) console.warn("push_cron", error.message);
}

type Device = { endpoint: string; p256dh: string; auth: string };

// 한 내용을 여러 기기로 보내는 일. 주소가 사라진 기기는 finish() 에서 목록에서 지움
function sender(db: Any, keys: { public_key: string; private_key: string }, content: Record<string, unknown>, ttl: number) {
  const payload = JSON.stringify(content);
  // 서명은 푸시 서버(구글·애플 등)마다 한 번만 만들어 재사용
  const signed: Record<string, Record<string, string>> = {};
  const gone: string[] = [];
  let sent = 0, failed = 0;

  async function one(s: Device) {
    try {
      const origin = new URL(s.endpoint).origin;
      signed[origin] ||= webpush.getVapidHeaders(origin, SITE, keys.public_key, keys.private_key, "aes128gcm") as Any;
      const enc = webpush.encrypt(s.p256dh, s.auth, payload, "aes128gcm");
      const res = await fetch(s.endpoint, {
        method: "POST",
        headers: { ...signed[origin], TTL: String(ttl), Urgency: "high", "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm" },
        body: enc.cipherText as Any,
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      await res.body?.cancel();
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) gone.push(s.endpoint); // 앱을 지웠거나 알림을 끈 기기
      else { failed++; console.warn("push 실패", res.status, new URL(s.endpoint).hostname); }
    } catch (e) { failed++; console.warn("push 오류", (e as Error).message); }
  }
  return {
    async to(rows: Device[]) { for (let i = 0; i < rows.length; i += PARALLEL) await Promise.all(rows.slice(i, i + PARALLEL).map(one)); },
    async finish() {
      for (const endpoint of gone) await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
      return { sent, failed, removed: gone.length };
    },
  };
}

async function remind(db: Any, token: unknown) {
  const c = ok(await db.from("push_cron").select("token").eq("id", 1).maybeSingle());
  if (!c || typeof token !== "string" || token !== c.token) throw new Fail(403, "권한이 없어요.");
  const keys = await vapidKeys(db);
  const devices: Device[] = ok(await db.rpc("prayer_remind_claim"));
  // 잠금 화면에 보일 수 있으므로 기도제목 내용은 넣지 않음
  const out = sender(db, keys, { title: "기도 시간이에요", body: "이번 주 기도제목으로 함께 기도해요.", url: "./#/q?tab=prayer", tag: "prayer" }, 3600);
  await out.to(devices);
  return await out.finish();
}

async function send(db: Any, id: number) {
  const p = ok(await db.from("popups").select("*").eq("id", id).maybeSingle());
  if (!p) throw new Fail(404, "글을 찾을 수 없어요.");
  if (p.starts_at && new Date(p.starts_at) > new Date()) throw new Fail(400, "시작 시각이 지난 뒤에 알림을 보낼 수 있어요.");

  const keys = await vapidKeys(db);

  // 먼저 '보냄'으로 표시: 알림을 누른 사람이 글을 읽을 수 있고, 두 번 누른 요청은 여기서 걸러짐
  const before = new Date(Date.now() - RESEND_GAP * 1000).toISOString();
  const mine = ok(await db.from("popups").update({ pushed_at: new Date().toISOString(), push_count: 0 })
    .eq("id", id).or(`pushed_at.is.null,pushed_at.lt.${before}`).select("id"));
  if (!mine.length) throw new Fail(409, "방금 보냈어요. 잠시 후에 다시 시도해 주세요.");

  const chars = Array.from(String(p.body || "").replace(/\s+/g, " ").trim());
  const out = sender(db, keys, {
    title: p.title,
    body: chars.length > 140 ? chars.slice(0, 140).join("") + "…" : chars.join(""),
    image: p.image_url || undefined,
    url: "./#/?popup=" + p.id,
    tag: "popup-" + p.id,
  }, 86400);

  // 정렬 기준(endpoint)을 이어 가며 읽음
  for (let last = ""; ;) {
    const rows = ok(await db.from("push_subscriptions").select("endpoint, p256dh, auth").gt("endpoint", last).order("endpoint").limit(PAGE));
    await out.to(rows);
    if (rows.length < PAGE) break;
    last = rows[rows.length - 1].endpoint;
  }
  const done = await out.finish();
  ok(await db.from("popups").update({ push_count: done.sent }).eq("id", id));
  return done;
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
    const db = createClient(URL_, SECRET_KEY, noSession);
    if (q.action === "key") {
      const [keys] = await Promise.all([vapidKeys(db), rememberUrl(db)]);
      return json({ key: keys.public_key });
    }
    if (q.action === "remind") return json(await remind(db, q.token));
    if (q.action === "send") {
      await needAdmin(req);
      if (!Number.isInteger(q.id)) throw new Fail(400, "보낼 글을 골라 주세요.");
      return json(await send(db, q.id));
    }
    throw new Fail(400, "알 수 없는 요청이에요.");
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "알림 서버에서 오류가 났어요. 잠시 후 다시 시도해 주세요." }, 500);
  }
});
