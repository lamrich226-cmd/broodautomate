// Essai du 06/12/2026 (panne) — copie de la mise en place de ingestudp.test.mts ; ci-dessous : la fonction « ingest » tombe en panne une fois.
// Test de « ingest-udp » (envoi des boîtiers par UDP via le webhook 1NCE) : logique pure + fonction complète avec faux Supabase,
// fausse fonction « ingest ». Données inventées.  node --experimental-strip-types --no-warnings tests/ingest/ingestudp.test.mts
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const ICI = path.dirname(new URL(import.meta.url).pathname);
const src = fs.readFileSync(path.join(ICI, "../../supabase/functions/ingest-udp/index.ts"), "utf8");
let ko = 0; const ok = (n: string, c: boolean, x?: unknown) => { console.log((c ? "  OK   " : "  ÉCHEC ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };
const a = src.indexOf("// ==== DÉBUT LOGIQUE PURE"), b = src.indexOf("// ==== FIN LOGIQUE PURE");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ba-udp-"));
fs.writeFileSync(path.join(dir, "pur.ts"), src.slice(a, b) + "\nexport { egal, texteDuPaquet, lireMorceau, recoller, accuser };\n");
const { egal, texteDuPaquet, lireMorceau, recoller, accuser } = await import(path.join(dir, "pur.ts"));
const ICCID = "89882280666680646327", SECRET = "s".repeat(40);
ok("comparaison de secrets", egal("abc", "abc") && !egal("abc", "abd") && !egal("abc", "abcd"));
ok("paquet en texte direct ou en base64", texteDuPaquet({ payload: { type: "STRING", value: "U1|1|0|1|x" } }) === "U1|1|0|1|x" && texteDuPaquet({ payload: { value: btoa("U1|2|0|1|é"), encoding: "base64" } }) !== null && texteDuPaquet({}) === null);
ok("morceau lu : séquence, n°, total, texte (le texte peut contenir des | )", JSON.stringify(lireMorceau("U1|12|1|3|a|b")) === JSON.stringify({ seq: 12, idx: 1, total: 3, data: "a|b" }));
ok("autres messages ignorés (OUVERT…, RECU…, n° hors limites)", lireMorceau("OUVERT v1.5.2 port 3000 signal 31") === null && lireMorceau("RECU lire 14") === null && lireMorceau("U1|1|3|3|x") === null && lireMorceau("U1|1|0|0|x") === null && lireMorceau("U1|1|0|99|x") === null && lireMorceau(null) === null);
ok("recollage dans le désordre, avec un doublon", recoller([{ idx: 2, total: 3, data: "C" }, { idx: 0, total: 3, data: "A" }, { idx: 1, total: 3, data: "B" }, { idx: 0, total: 3, data: "A" }]) === "ABC");
ok("recollage : il en manque → null ; totaux incohérents → null", recoller([{ idx: 0, total: 3, data: "A" }, { idx: 2, total: 3, data: "C" }]) === null && recoller([{ idx: 0, total: 2, data: "A" }, { idx: 1, total: 3, data: "B" }]) === null);

const nce0: any[] = []; const fnce = (async (url: string, init: any) => { nce0.push([String(url), init.body]); return String(url).endsWith("/oauth/token") ? new Response(JSON.stringify({ access_token: "J" })) : new Response("{}", { status: 202 }); }) as unknown as typeof fetch;
ok("accusé : jeton puis « ok 12 » en UDP port 3000, Send now", (await accuser(fnce, "u", "p", ICCID, 12)) === true && nce0.length === 2 && JSON.parse(nce0[1][1]).payload === "ok 12" && JSON.parse(nce0[1][1]).port === 3000 && JSON.parse(nce0[1][1]).requestMode === "SEND_NOW" && nce0[1][0].endsWith("/v1/integrate/devices/" + ICCID + "/actions/UDP"), nce0);
// faux Supabase minimal (tables en mémoire, clés composées)
const T: Record<string, any[]> = { ba_udp_morceaux: [], ba_udp_faits: [], devices: [{ id: "d1", iccid: "89882280666680646327" }], ba_demandes: [{ id: 77, device_id: "d1", statut: "attente" }, { id: 78, device_id: "autre", statut: "attente" }, { id: 79, device_id: "d1", statut: "faite" }] };
class Q { t: string; op = "select"; p: any = null; f: ((r: any) => boolean)[] = []; one = false; conflict = "";
  constructor(t: string) { this.t = t; }
  update(p: any) { this.op = "update"; this.p = p; return this; } in(k: string, vs: any[]) { this.f.push(r => vs.includes(r[k])); return this; }
  cnt = false; select(_c?: string, o?: any) { if (o && o.count) this.cnt = true; return this; } insert(p: any) { this.op = "insert"; this.p = p; return this; } upsert(p: any, o: any) { this.op = "upsert"; this.p = p; this.conflict = o.onConflict; return this; } delete() { this.op = "delete"; return this; }
  eq(k: string, v: any) { this.f.push(r => r[k] === v); return this; } lt(k: string, v: any) { this.f.push(r => String(r[k]) < String(v)); return this; } maybeSingle() { this.one = true; return this; }
  gte(k: string, v: any) { this.f.push(r => r[k] != null && String(r[k]) >= String(v)); return this; } limit(n: number) { this.lim = n; return this; }
  order(k: string, o: any) { this.tri = { k, asc: !(o && o.ascending === false) }; return this; } lim = 0; tri: any = null;
  then(res: any) { const tab = T[this.t]; let m = tab.filter(r => this.f.every(g => g(r)));
    if (this.tri) { const { k, asc } = this.tri; m = m.slice().sort((x, y) => (x[k] > y[k] ? 1 : x[k] < y[k] ? -1 : 0) * (asc ? 1 : -1)); }
    if (this.lim && this.op === "select") m = m.slice(0, this.lim);
    if (this.op === "update") { m.forEach(r => Object.assign(r, this.p)); return res({ error: null }); }
    if (this.op === "delete") { T[this.t] = tab.filter(r => !m.includes(r)); return res({ error: null }); }
    if (this.op === "insert") { const keys = Object.keys(this.p).filter(k => k === "iccid" || k === "seq"); if (tab.some(r => keys.every(k => r[k] === this.p[k]))) return res({ error: { message: "doublon" } }); tab.push({ fait_at: new Date().toISOString(), ...this.p }); return res({ error: null }); }
    if (this.op === "upsert") { const ks = this.conflict.split(","); const i = tab.findIndex(r => ks.every(k => r[k] === this.p[k])); const ligne = { recu_at: new Date().toISOString(), ...this.p }; if (i >= 0) tab[i] = ligne; else tab.push(ligne); return res({ error: null }); }
    if (this.cnt) return res({ count: m.length, data: null, error: null });
    return res({ data: this.one ? (m[0] ?? null) : m, error: null }); } }
(globalThis as any).__fake = { createClient: () => ({ from: (t: string) => new Q(t) }) };
const env: Record<string, string> = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', INGEST_UDP_SECRET: SECRET };
let handler: any = null; (globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: any) => { handler = h; } };
const transmis: { url: string; secret: string; corps: any }[] = [];
const nce: { url: string; corps: any }[] = [];
(globalThis as any).fetch = async (url: string, init: any) => {
  if (String(url).includes("api.1nce.com")) { nce.push({ url: String(url), corps: String(url).endsWith("/oauth/token") ? init.body : JSON.parse(init.body) }); return String(url).endsWith("/oauth/token") ? new Response(JSON.stringify({ access_token: "J" }), { status: 200 }) : new Response("{}", { status: 202 }); }
  transmis.push({ url: String(url), secret: init.headers["x-ba-udp"], corps: JSON.parse(init.body) }); return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
env.NCE_API_USER = "u"; env.NCE_API_PASSWORD = "p";
fs.writeFileSync(path.join(dir, "fn.ts"), src.replace(/^import \{ createClient \} from "jsr:@supabase\/supabase-js@2";/m, "const { createClient } = (globalThis as any).__fake;"));
await import(path.join(dir, "fn.ts"));
const envoyer = async (texte: string, opts: { secret?: string; base64?: boolean; iccid?: string | null } = {}) => {
  const corps = { type: "TELEMETRY_DATA", source: "UDP", id: "m" + Math.random(), received: String(Date.now()), version: 1, payload: opts.base64 ? { type: "STRING", value: btoa(unescape(encodeURIComponent(texte))), encoding: "base64" } : { type: "STRING", value: texte }, device: { iccid: opts.iccid === undefined ? ICCID : opts.iccid, imsi: "1", ip: "10.0.0.1" } };
  const r = await handler(new Request("https://x/functions/v1/ingest-udp", { method: "POST", headers: { "x-ba-udp": opts.secret ?? SECRET }, body: JSON.stringify(corps) }));
  return { s: r.status, j: await r.json().catch(() => ({})) };
};

// ---------- PANNE : « ingest » répond 500 au premier envoi (base surchargée, démarrage raté…) ----------
let panne = 1;
const appelsIngest: number[] = [];
(globalThis as any).fetch = async (url: string, init: any) => {
  if (String(url).includes("api.1nce.com")) { nce.push({ url: String(url), corps: String(url).endsWith("/oauth/token") ? init.body : JSON.parse(init.body) }); return String(url).endsWith("/oauth/token") ? new Response(JSON.stringify({ access_token: "J" }), { status: 200 }) : new Response("{}", { status: 202 }); }
  const corps = JSON.parse(init.body); appelsIngest.push(corps.seq);
  if (panne > 0) { panne--; return new Response(JSON.stringify({ ok: false, error: "base de données : délai dépassé" }), { status: 500 }); }
  transmis.push({ url: String(url), secret: init.headers["x-ba-udp"], corps }); return new Response(JSON.stringify({ ok: true }), { status: 200 }); };
const releve = JSON.stringify({ fw: "1.7.0 1NCE UDP", seq: 41, st: "ok", stok: true, raw: "DXS*x\r\nVA1*300*1\r\nDXE*1" });
console.log("\n== Panne de « ingest » pendant un relevé UDP");
let r1 = await envoyer("U1|41|0|1|" + releve);
ok("1er essai : ingest en panne → pas d'accusé pour le boîtier", r1.j.ok === false && !nce.some(n => n.corps && n.corps.payload === "ok 41"), r1);
let r2 = await envoyer("U1|41|0|1|" + releve);          // le boîtier réessaie (même n°) après 30 s sans accusé
ok("2e essai du boîtier : le relevé est de nouveau transmis à ingest (et enregistré)", appelsIngest.length === 2 && transmis.some(t => t.corps.seq === 41), { reponse: r2.j, appelsIngest, enregistres: transmis.map(t => t.corps.seq) });
ok("le boîtier reçoit « ok 41 » seulement si le relevé est vraiment enregistré", !(r2.j.deja === true && nce.some(n => n.corps && n.corps.payload === "ok 41") && !transmis.some(t => t.corps.seq === 41)), { reponse: r2.j, accuses: nce.filter(n => n.corps && /^ok/.test(String(n.corps.payload))).map(n => n.corps.payload) });

// ---------- v5.38 : un réessai qui arrive PENDANT l'enregistrement ne reçoit pas « ok » (sinon le boîtier jetterait un relevé pas encore sûr)
console.log("\n== Réessai pendant l'enregistrement");
T.ba_udp_faits.push({ iccid: ICCID, seq: 42, fait_at: new Date().toISOString() });                 // pris par un premier appel, encore en cours
T.ba_udp_morceaux.push({ iccid: ICCID, seq: 42, idx: 0, total: 1, data: "{}", recu_at: new Date().toISOString() });
let avantAcc = nce.length;
let r3 = await envoyer("U1|42|0|1|" + JSON.stringify({ fw: "1.7.0", seq: 42, raw: "DXS*x\r\nDXE*1" }));
ok("réessai pendant l'enregistrement : « en cours », PAS d'accusé", r3.j.deja === true && r3.j.enCours === true && !nce.slice(avantAcc).some(n => n.corps && n.corps.payload === "ok 42"), { r3: r3.j, nce: nce.slice(avantAcc) });
T.ba_udp_morceaux = T.ba_udp_morceaux.filter(m => m.seq !== 42);                                   // l'enregistrement a réussi (morceaux effacés)
avantAcc = nce.length;
r3 = await envoyer("U1|42|0|1|" + JSON.stringify({ fw: "1.7.0", seq: 42, raw: "DXS*x\r\nDXE*1" }));
ok("réessai après l'enregistrement : « ok 42 » renvoyé (le boîtier peut l'oublier)", r3.j.deja === true && r3.j.enCours === false && nce.slice(avantAcc).some(n => n.corps && n.corps.payload === "ok 42"), { r3: r3.j, nce: nce.slice(avantAcc) });
ok("après un enregistrement réussi : plus aucun morceau gardé pour ce relevé", !T.ba_udp_morceaux.some(m => m.seq === 41), T.ba_udp_morceaux);

// ---------- v5.38 : jeton 1NCE gardé pendant sa validité ; refusé (401) → un neuf, une seule fois
console.log("\n== Jeton 1NCE");
const appels: string[] = []; let refuser = 0;
const f2 = (async (url: string, _init: any) => { appels.push(String(url).endsWith("/oauth/token") ? "jeton" : "udp");
  if (String(url).endsWith("/oauth/token")) return new Response(JSON.stringify({ access_token: "J" + appels.length, expires_in: 3600 }));
  if (refuser > 0) { refuser--; return new Response("{}", { status: 401 }); } return new Response("{}", { status: 202 }); }) as unknown as typeof fetch;
const okA = await accuser(f2, "u2", "p2", ICCID, 1), okB = await accuser(f2, "u2", "p2", ICCID, 2);
ok("2 accusés de suite : 1 seul jeton demandé (3 appels au lieu de 4)", okA && okB && appels.join(",") === "jeton,udp,udp", appels);
appels.length = 0; refuser = 1;
const okC = await accuser(f2, "u2", "p2", ICCID, 3);
ok("jeton refusé par 1NCE (401) : un neuf, puis l'accusé passe", okC === true && appels.join(",") === "udp,jeton,udp", appels);
appels.length = 0; refuser = 5;
const okD = await accuser(f2, "u2", "p2", ICCID, 4);
ok("refusé deux fois : abandon propre (false), pas de boucle (2 essais au plus)", okD === false && appels.join(",") === "udp,jeton,udp", appels);
const fPanne = (async () => { throw new Error("réseau"); }) as unknown as typeof fetch;
ok("réseau en panne : false, aucune exception", (await accuser(fPanne, "u3", "p3", ICCID, 5)) === false);
if (ko) { console.log("\n" + ko + " ÉCHEC(S)"); process.exit(1); } else console.log("\nTOUT EST OK");
