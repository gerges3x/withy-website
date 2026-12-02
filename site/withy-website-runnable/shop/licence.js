// Withy licences for the website's Worker (get-withy.app): makes keys and runs activation (2 computers per key).
// Drop this file next to shop/worker.js and follow tools/LicenceServer/README.md. No other dependencies.
//
// Keys (what the apps check offline, Core/Licensing/Licence.cs and SnowBuddy/src/Platform/Licence.cs):
//   WITHY- + base64url("2|<product>|<owner>|<yyyy-MM-dd>") + "." + base64url(ECDSA P-256 SHA-256 signature, raw r||s)
//   product: "withy" (Withy.exe), "snowbuddy" (Snowbuddy.exe), "pro" (Withy Pro; also opens the other two).
// Activation tokens: WACT- + base64url("a1|<key id>|<device id>|<yyyy-MM-dd>") + "." + signature.
//
// Routes (all POST, JSON):
//   /api/licence/activate   {key, device, name, app} -> {ok:true, token} | {ok:false, error:"invalid"|"product"|"limit"|"revoked"}
//   /api/licence/deactivate {key, device}            -> {ok:true} | {ok:false, error:"invalid"|"unknown"}
//   /api/licence/check      {key, device}            -> {ok:true} | {ok:false, error:"invalid"|"revoked"|"unknown"}
//   Admin, header "Authorization: Bearer <ADMIN_TOKEN>":
//   /api/licence/admin/make   {product, name, email} -> {ok, key}
//   /api/licence/admin/info   {key} -> {ok, product, owner, devices:[{id,name,app,at}], revoked, max}
//   /api/licence/admin/reset  {key} -> frees every computer on the key
//   /api/licence/admin/remove {key, device} -> frees one computer
//   /api/licence/admin/revoke {key, revoked:true|false}
//
// Env: PUBLIC_KEY (var, base64 SPKI = LicenceKey.SellerPublicKey in the apps), PRIVATE_KEY (secret, PKCS#8 PEM on ONE line
// or with \n), ADMIN_TOKEN (secret). Storage: KV binding LICENCES if present, else SHOP; keys are stored as "lic:<key id>".

export const MAX_DEVICES = 2;
export const PRODUCTS = ["withy", "snowbuddy", "pro"];
/** The shop's product ids (worker.js PRODUCTS) -> licence product. */
export const SHOP_PRODUCT = { "christmas-edition": "withy", companion: "snowbuddy", bundle: "pro" };
export const PRODUCT_NAME = { withy: "Withy", snowbuddy: "Snowbuddy", pro: "Withy Pro" };

const enc = new TextEncoder();
const PREFIX = "/api/licence/";

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});

function b64urlToBytes(s) {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
function bytesToB64url(b) {
  let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function pemToBytes(pem) {
  const body = String(pem).replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  return Uint8Array.from(atob(body), c => c.charCodeAt(0));
}
const today = () => new Date().toISOString().slice(0, 10);

let cache = { pub: null, priv: null, pubText: null, privText: null };
async function pubKey(env) {
  if (cache.pubText !== env.PUBLIC_KEY) {
    cache.pub = await crypto.subtle.importKey("spki", Uint8Array.from(atob(env.PUBLIC_KEY), c => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    cache.pubText = env.PUBLIC_KEY;
  }
  return cache.pub;
}
async function privKey(env) {
  if (!env.PRIVATE_KEY) throw new Error("PRIVATE_KEY is not set");
  if (cache.privText !== env.PRIVATE_KEY) {
    cache.priv = await crypto.subtle.importKey("pkcs8", pemToBytes(env.PRIVATE_KEY), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    cache.privText = env.PRIVATE_KEY;
  }
  return cache.priv;
}
async function sign(env, text) {
  const payload = enc.encode(text);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await privKey(env), payload);
  return bytesToB64url(payload) + "." + bytesToB64url(sig);
}

/** Owner text as the apps show it: "Name (email)", or whichever was given. No "|" allowed. */
export function ownerText(name, email) {
  const n = String(name || "").replace(/\|/g, " ").trim(), e = String(email || "").replace(/\|/g, " ").trim();
  return n && e ? `${n} (${e})` : n || e;
}

/** Makes a licence key. product: "withy" | "snowbuddy" | "pro" (or a shop id, e.g. "bundle"). */
export async function makeKey(env, product, owner) {
  const p = SHOP_PRODUCT[product] || product;
  if (!PRODUCTS.includes(p)) throw new Error("unknown product: " + product);
  const o = String(owner || "").replace(/\|/g, " ").trim();
  if (!o) throw new Error("owner is empty");
  return "WITHY-" + await sign(env, `2|${p}|${o}|${today()}`);
}

/** Checks a key. Returns {product, owner, issued} or null. */
export async function verifyKey(env, key) {
  const k = String(key || "").replace(/\s+/g, "");
  if (!/^WITHY-/i.test(k) || !env.PUBLIC_KEY) return null;
  const dot = k.indexOf(".", 6);
  if (dot < 0) return null;
  try {
    const payload = b64urlToBytes(k.slice(6, dot)), sig = b64urlToBytes(k.slice(dot + 1));
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, await pubKey(env), sig, payload))) return null;
    const p = new TextDecoder().decode(payload).split("|");
    if (p.length !== 4 || p[0] !== "2" || !PRODUCTS.includes(p[1]) || !p[2] || !/^\d{4}-\d{2}-\d{2}$/.test(p[3])) return null;
    return { product: p[1], owner: p[2], issued: p[3] };
  } catch { return null; }
}

/** Does a key for keyProduct open the app? Pro opens all three. */
export const opens = (keyProduct, app) => keyProduct === app || keyProduct === "pro";

/** Same as Activation.KeyId in the apps: first 32 hex chars (upper case) of SHA-256 of the key, spaces removed, upper-cased. */
export async function keyId(key) {
  const k = String(key).replace(/\s+/g, "").toUpperCase();
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(k)));
  return [...h].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase().slice(0, 32);
}

const kv = env => env.LICENCES || env.SHOP;
const load = async (env, kid) => JSON.parse((await kv(env).get("lic:" + kid)) || "null") || { devices: [], revoked: false };
const save = (env, kid, rec) => kv(env).put("lic:" + kid, JSON.stringify(rec));

/** Handles /api/licence/*. Returns a Response, or null when the path is not ours (let the shop handle it). */
export async function handleLicence(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX)) return null;
  if (request.method !== "POST") return json({ ok: false, error: "method" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "bad-request" }, 400); }
  const route = url.pathname.slice(PREFIX.length);

  if (route.startsWith("admin/")) {
    if (!env.ADMIN_TOKEN || request.headers.get("authorization") !== `Bearer ${env.ADMIN_TOKEN}`) return json({ ok: false, error: "forbidden" }, 403);
    if (route === "admin/make") {
      const owner = ownerText(body.name, body.email);
      if (!owner) return json({ ok: false, error: "owner" }, 400);
      try { return json({ ok: true, key: await makeKey(env, body.product, owner) }); }
      catch (e) { return json({ ok: false, error: String(e.message || e) }, 400); }
    }
    const info = await verifyKey(env, body.key);
    if (!info) return json({ ok: false, error: "invalid" });
    const kid = await keyId(body.key), rec = await load(env, kid);
    if (route === "admin/info") return json({ ok: true, ...info, devices: rec.devices, revoked: !!rec.revoked, max: MAX_DEVICES });
    if (route === "admin/reset") { rec.devices = []; await save(env, kid, rec); return json({ ok: true }); }
    if (route === "admin/remove") { rec.devices = rec.devices.filter(d => d.id !== String(body.device)); await save(env, kid, rec); return json({ ok: true }); }
    if (route === "admin/revoke") { rec.revoked = body.revoked !== false; await save(env, kid, rec); return json({ ok: true, revoked: rec.revoked }); }
    return json({ ok: false, error: "not-found" }, 404);
  }

  const device = String(body.device || "");
  if (!/^[0-9A-F]{24}$/.test(device)) return json({ ok: false, error: "bad-request" }, 400);
  const info = await verifyKey(env, body.key);
  if (!info) return json({ ok: false, error: "invalid" });
  const kid = await keyId(body.key), rec = await load(env, kid);

  if (route === "activate") {
    const app = String(body.app || "");
    if (app && PRODUCTS.includes(app) && !opens(info.product, app)) return json({ ok: false, error: "product" });
    if (rec.revoked) return json({ ok: false, error: "revoked" });
    const known = rec.devices.find(d => d.id === device);
    if (!known) {
      if (rec.devices.length >= MAX_DEVICES) return json({ ok: false, error: "limit", max: MAX_DEVICES });
      rec.devices.push({ id: device, name: String(body.name || "").slice(0, 60), app: app.slice(0, 20), at: new Date().toISOString() });
      await save(env, kid, rec);
    }
    return json({ ok: true, token: "WACT-" + await sign(env, `a1|${kid}|${device}|${today()}`) });
  }
  if (route === "check") {
    if (rec.revoked) return json({ ok: false, error: "revoked" });
    return json(rec.devices.some(d => d.id === device) ? { ok: true } : { ok: false, error: "unknown" });
  }
  if (route === "deactivate") {
    const before = rec.devices.length;
    rec.devices = rec.devices.filter(d => d.id !== device);
    if (rec.devices.length === before) return json({ ok: false, error: "unknown" });
    await save(env, kid, rec);
    return json({ ok: true });
  }
  return json({ ok: false, error: "not-found" }, 404);
}
