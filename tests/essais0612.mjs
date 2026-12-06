// Essais du 06/12/2026 — les 7 tests « fonctionnement » appliqués à Broodautomate, dans la VRAIE appli (Chromium) avec le faux
// Supabase (fake_supabase_server.js). Données inventées : aucune vraie machine, aucune vraie donnée.
//   1. Concurrence      : deux appareils écrivent en même temps (le dernier pain, un Remplir annulé pendant qu'on charge)
//   2. Idempotence      : réponse perdue puis renvoi, même relevé reçu deux fois, vieux relevé arrivé en retard, double « Terminer »
//   4. Pannes           : relevé de départ effacé + relevé d'une autre machine (ce qui s'est passé le 04/12), relevé abîmé, réseau coupé
//   6. Isolation        : déconnexion (copie gardée sur l'appareil), relevé d'une autre machine, appareil dans un autre fuseau horaire
//   7. Transitions      : alerte technique archivée / supprimée, Remplir terminé puis modifié
// Chaque essai dit ce qui DEVRAIT se passer. « ÉCHEC » = un défaut trouvé (pas une erreur de l'essai).
// NODE_PATH=/opt/npm-tools/node_modules node essais0612.mjs ..
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import vm from "node:vm";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");

const ROOT = path.resolve(process.argv[2] || "..");
const TESTS = path.dirname(new URL(import.meta.url).pathname), NM = path.join(TESTS, "node_modules");
const LIB = {
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js": NM + "/@supabase/supabase-js/dist/umd/supabase.js",
  "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js": NM + "/chart.js/dist/chart.umd.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js": NM + "/xlsx/dist/xlsx.full.min.js"
};
const TY = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TY[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(res);
});
const SEUL = process.env.SEUL || ""; const run = n => !SEUL || SEUL.split(",").includes(n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const resultats = [];
let ko = 0;
const ok = (test, n, c, x) => {
  console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c || x === undefined ? "" : "  → " + JSON.stringify(x).slice(0, 700)));
  resultats.push({ test, n, ok: !!c, x: c ? undefined : x }); if (!c) ko++;
};
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---------- relevés inventés (format Power Lift), avec le vrai contrôle G85 ----------
const ctxP = { console }; ctxP.window = ctxP; vm.createContext(ctxP);
vm.runInContext("var BA = window.BA = {};", ctxP);
vm.runInContext(lire("js/evadts-parser.js"), ctxP);
const P = vm.runInContext("BA.EvaDts", ctxP);
const { scenario } = await import(path.join(ROOT, "lilygo/essais/releves_inventes.mjs"));
const { releve: fabriquer } = scenario(P);
const rel = (ventes, o = {}) => fabriquer({ serie: o.serie || "FAS000000001", ventes, carte: 0, lectures: o.lectures || 100, evenements: [], erreurs: [], coupures: 0, temps: [] });

const now = Date.now(), H = 3600000, MIN = 60000, DAY = 86400000;
const DEV = "d0000000-0000-0000-0000-00000000000a", MID = "FAS-ESSAI0001";
const USERS = [
  { id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" },
  { id: "99999999-2222-3333-4444-555555555555", email: "op@test.be", password: "Secret-456", meta: { role: "operator" } }];
// une machine inventée : sélections 11, 15, 19 (place 99) ; o.lots : quantités de départ
function etat(o = {}) {
  const q = o.lots || { 11: 60, 15: 60, 19: 60 };
  let id = 100;
  return {
    v: 1, hv: 1, seq: 5000, real: { v: 5, created: now - 9 * DAY }, daily: {}, epoch: "essai0612", moves: [], thr48: true, orders: [], missions: [], interventions: [], journal: [], applied: [], events: [],
    machines: [{ id: MID, num: 1, street: "Rue Inventée 1", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: 4.5,
      sels: [11, 15, 19].map((n, k) => ({ n, cap: 99, type: ["blanc", "gris", "sandwich"][k], price: 3, lots: q[n] ? [{ id: id++, qty: q[n], date: now - 10 * H }] : [] })),
      lastSale: null, lastSeen: now - 3 * H, nextSale: null, tempUntil: null, powerUntil: null }],
    settings: { dayHour: 4, tempMax: 18, tempMin: 2, emptyPct: 0, thrHours: 48, ecouteMin: 15, salePrice: 3, cardFeePct: 1.5, fixedMonthly: 150, returnTargetPct: 5,
      forecast: { weeks: 8, hourly: "typical", source: "auto", minWeeks: 4, safetyPct: 15, weighting: "recent", manualWeeks: 8, anomalyHours: 3, excludeSpecial: true, nextVisitHours: 24, excludeAnomalies: true } },
    customTypes: [], dayDecisions: {}, profileManual: {}, calendar: []
  };
}
function monde(o = {}) {
  const fake = new FakeSupabase({ boitiers: true, users: USERS });
  fake.baState = [{ id: "main", version: 3, data: etat(o), updated_at: new Date(now).toISOString() }];
  fake.t.machines = [{ id: MID, name: "Rue Inventée 1", city: "Antwerpen", serial: null, model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
  fake.t.devices.push({ id: DEV, name: "Boîtier essai", machine_id: MID, key_hash: "a".repeat(64), last_seen: new Date(now - 2 * MIN).toISOString(), created_at: "2026-10-27T10:00:00Z",
    info: { fw: "1.7.0 1NCE UDP", mode: 0, stok: true, st: "ok", hb: 30, rd: 60, ec: 900, lok: Math.floor((now - MIN) / 1000), rssi: 18, op: "20601", seq: 10, up: 7200, lu: 2, ko: 0 } });
  fake._rid = 0;
  return fake;
}

let browser, URL0;
const errs = [];
async function appareil(fake, nom, o = {}) {
  const ctx = o.ctx || await browser.newContext({ locale: "fr-BE", timezoneId: o.tz || "Europe/Brussels", viewport: o.tel ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: !!o.tel, hasTouch: !!o.tel });
  if (!o.ctx) {
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_mode", "classic"); localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, nom);
  }
  const p = await ctx.newPage();
  p.on("pageerror", e => errs.push(nom + " : " + e.message));
  const page = o.page || "index.html", op = page === "operateur.html";
  await p.goto(URL0 + page);
  await p.waitForSelector("#login-email", { timeout: 20000 });
  await p.fill("#login-email", op ? "op@test.be" : "amor@test.be"); await p.fill("#login-pass", op ? "Secret-456" : "Secret-123"); await p.click("#login-go");
  await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" });
  await sleep(2000);
  return { p, ctx };
}
// un relevé arrive dans la base (comme s'il venait du boîtier) puis l'appareil le traite
async function arrive(fake, p, texte, o = {}) {
  const id = ++fake._rid;
  fake.t.device_reports.push({ id, device_id: DEV, machine_id: MID, raw: texte, role: o.role || "boitier", received_at: o.at || new Date(now - 60 * MIN + id * MIN).toISOString() });
  await p.evaluate(() => BA.Boitiers.refresh(true));
  for (let k = 0; k < 60; k++) { if (await p.evaluate(n => ((BA.Store.get().machines[0].g4 || {}).rid || 0) >= n, id)) break; await sleep(150); }
  await attendreEnvoi(p);
  return id;
}
async function attendreEnvoi(p) { for (let k = 0; k < 80; k++) { if (await p.evaluate(() => BA.Store.pendingCount() === 0)) return true; await sleep(150); } return false; }
const photo = p => p.evaluate(() => {
  const s = BA.Store.get(), m = s.machines[0];
  const q = n => { const x = m.sels.find(y => y.n === n); return x ? x.lots.reduce((a, l) => a + l.qty, 0) : null; };
  const jour = Object.values(s.daily).reduce((a, d) => { const r = d[1]; if (r) { a.s += r.s || 0; a.r += r.r || 0; a.x += r.x || 0; a.l += r.l || 0; } return a; }, { s: 0, r: 0, x: 0, l: 0 });
  return { ventes: s.journal.filter(j => j.k === "sale").length, rm: s.journal.filter(j => j.k === "rm").length, load: s.journal.filter(j => j.k === "load").length,
    stock: { 11: q(11), 15: q(15), 19: q(19) }, jour, base: (m.g4 || {}).base, ev: s.events.map(e => e.code), version: BA.Store.status().version };
});
const base = fake => fake.baState.find(r => r.id === "main");

(async () => {
  await new Promise(r => srv.listen(0, r));
  URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  browser = await chromium.launch();
  const T0 = Date.now();

  // =====================================================================================================
  if (run("1")) {
  console.log("\n== 1. CONCURRENCE");
    console.log("-- 1a. Le dernier pain : deux appareils hors ligne le retirent chacun, puis le réseau revient en même temps");
    const fake = monde({ lots: { 11: 1, 15: 5, 19: 5 } });
    const A = await appareil(fake, "A"), B = await appareil(fake, "B", { tel: true });
    const v0 = base(fake).version;
    fake.setOffline("A", true); fake.setOffline("B", true);
    const lotId = await A.p.evaluate(() => BA.Store.get().machines[0].sels[0].lots[0].id);
    const ra = await A.p.evaluate(id => BA.Actions.removeBread(1, 11, [{ lotId: id, qty: 1 }], "old", "A"), lotId);
    const rb = await B.p.evaluate(id => BA.Actions.removeBread(1, 11, [{ lotId: id, qty: 1 }], "damaged", "B"), lotId);
    fake.setOffline("A", false); fake.setOffline("B", false);
    await Promise.all([A.p.evaluate(() => BA.Store.flush()), B.p.evaluate(() => BA.Store.flush())]);
    await attendreEnvoi(A.p); await attendreEnvoi(B.p);
    await Promise.all([A.p.evaluate(() => BA.Store.pull()), B.p.evaluate(() => BA.Store.pull())]); await sleep(800);
    const d = base(fake).data, sel = d.machines[0].sels.find(x => x.n === 11);
    const rmDb = (d.journal || []).filter(j => j.k === "rm" && j.s === 11);
    const xJour = Object.values(d.daily || {}).reduce((a, x) => a + ((x[1] && x[1].x) || 0), 0);
    const pa = await photo(A.p), pb = await photo(B.p);
    ok(1, "chaque appareil a pu retirer le pain hors ligne", ra && ra.removed === 1 && rb && rb.removed === 1, { ra, rb });
    ok(1, "dans la base : le pain n'est retiré qu'UNE fois (stock 0, jamais −1)", sel.lots.reduce((a, l) => a + l.qty, 0) === 0 && rmDb.length === 1 && xJour === 1, { lots: sel.lots, rm: rmDb.length, xJour });
    ok(1, "les deux appareils finissent d'accord avec la base (même stock, même version)", JSON.stringify(pa.stock) === JSON.stringify(pb.stock) && pa.version === pb.version && pa.version === base(fake).version, { pa: [pa.stock, pa.version], pb: [pb.stock, pb.version], db: base(fake).version });
    ok(1, `écritures dans la base : ${base(fake).version - v0} (une seule utile, l'autre refaite puis abandonnée)`, base(fake).version - v0 >= 1, base(fake).version - v0);
    const histB = await B.p.evaluate(() => (BA.Store.get().journal || []).filter(j => j.k === "rm" && j.s === 11).map(j => j.x));
    ok(1, "l'appareil B montre le même historique que la base (un seul retrait, celui qui est arrivé le premier)", histB.length === 1, histB);
    await A.ctx.close(); await B.ctx.close();

    console.log("-- 1b. Deux changements différents au même moment (prix sur A, retrait sur B) : les deux sont gardés");
    const f2 = monde();
    const A2 = await appareil(f2, "A"), B2 = await appareil(f2, "B", { tel: true });
    f2.setOffline("A", true); f2.setOffline("B", true);
    await A2.p.evaluate(() => BA.Actions.updateSelection(1, 15, { price: 3.5 }));
    const lot15 = await B2.p.evaluate(() => BA.Store.get().machines[0].sels[1].lots[0].id);
    await B2.p.evaluate(id => BA.Actions.removeBread(1, 15, [{ lotId: id, qty: 2 }], "old", ""), lot15);
    f2.setOffline("A", false); f2.setOffline("B", false);
    await Promise.all([A2.p.evaluate(() => BA.Store.flush()), B2.p.evaluate(() => BA.Store.flush())]);
    await attendreEnvoi(A2.p); await attendreEnvoi(B2.p);
    const s15 = base(f2).data.machines[0].sels.find(x => x.n === 15);
    ok(1, "le prix (A) ET le retrait (B) sont tous les deux dans la base", Number(s15.price) === 3.5 && s15.lots.reduce((a, l) => a + l.qty, 0) === 58, { prix: s15.price, stock: s15.lots.reduce((a, l) => a + l.qty, 0) });
    await A2.ctx.close(); await B2.ctx.close();

    console.log("-- 1c. Remplir : l'opérateur charge le pain hors ligne pendant que l'admin annule ce Remplir");
    const f3 = monde({ lots: { 11: 0, 15: 0, 19: 0 } });
    const ADM = await appareil(f3, "admin"), OP = await appareil(f3, "op", { tel: true });
    const itId = await OP.p.evaluate(() => BA.Actions.startIntervention(1)); await attendreEnvoi(OP.p);
    await OP.p.evaluate(it => BA.Actions.applyInventory(it, { 11: 0, 15: 0, 19: 0 }), itId);
    await OP.p.evaluate(it => BA.Actions.applyRemoval(it, [], "none"), itId); await attendreEnvoi(OP.p);
    await ADM.p.evaluate(() => BA.Store.pull()); await sleep(500);
    f3.setOffline("op", true);                                   // dans le magasin : plus de réseau
    const charge = await OP.p.evaluate(it => BA.Actions.applyLoad(it, { 11: 6, 15: 6, 19: 6 }, Date.now()), itId);
    const annule = await ADM.p.evaluate(it => BA.Actions.cancelIntervention(it), itId); await attendreEnvoi(ADM.p);
    f3.setOffline("op", false); await OP.p.evaluate(() => BA.Store.flush()); await attendreEnvoi(OP.p);
    const d3 = base(f3).data, it3 = d3.interventions.find(x => x.id === itId);
    const stockDb = d3.machines[0].sels.reduce((a, x) => a + x.lots.reduce((b, l) => b + l.qty, 0), 0);
    const opVoit = await OP.p.evaluate(() => BA.Store.get().machines[0].sels.reduce((a, x) => a + x.lots.reduce((b, l) => b + l.qty, 0), 0));
    ok(1, "l'opérateur voyait « Terminé » sur son téléphone (18 pains chargés)", charge === true, charge);
    ok(1, "les 18 pains vraiment mis dans la machine sont dans le stock de la base", stockDb === 18, { statut: it3 && it3.status, stockBase: stockDb, stockSurLeTelephone: opVoit, annuleParAdmin: annule });
    await ADM.ctx.close(); await OP.ctx.close();
  }

  // =====================================================================================================
  if (run("2")) {
  console.log("\n== 2. IDEMPOTENCE");
    console.log("-- 2a. Écriture faite, mais la réponse se perd (réseau coupé juste après) : l'appareil renvoie");
    const fake = monde();
    const A = await appareil(fake, "A");
    const v0 = base(fake).version;
    fake.device("A").dropNext = 1;
    const lot = await A.p.evaluate(() => BA.Store.get().machines[0].sels[1].lots[0].id);
    await A.p.evaluate(id => BA.Actions.removeBread(1, 15, [{ lotId: id, qty: 1 }], "old", ""), lot);
    for (let k = 0; k < 60 && await A.p.evaluate(() => BA.Store.pendingCount()) > 0; k++) await sleep(300);
    await A.p.evaluate(() => BA.Store.pull()); await sleep(500);
    const d = base(fake).data;
    const rm = d.journal.filter(j => j.k === "rm").length, q15 = d.machines[0].sels.find(x => x.n === 15).lots.reduce((a, l) => a + l.qty, 0);
    ok(2, "le retrait n'est fait qu'une fois (1 ligne d'historique, stock 59, pas 58)", rm === 1 && q15 === 59, { rm, q15, ecritures: base(fake).version - v0 });
    await A.ctx.close();

    console.log("-- 2b/2c. Relevés : le même relevé reçu deux fois, puis un VIEUX relevé qui arrive en retard");
    const f2 = monde();
    const B = await appareil(f2, "B");
    await arrive(f2, B.p, rel({ 11: 50, 15: 20, 19: 60 }));                       // départ
    await arrive(f2, B.p, rel({ 11: 52, 15: 20, 19: 60 }));                       // 2 ventes
    let ph = await photo(B.p);
    ok(2, "départ puis 2 ventes : 2 ventes comptées", ph.ventes === 2, ph.ventes);
    await arrive(f2, B.p, rel({ 11: 52, 15: 20, 19: 60 }));                       // le boîtier renvoie le même
    ph = await photo(B.p);
    ok(2, "le même relevé une 2e fois : toujours 2 ventes", ph.ventes === 2, ph.ventes);
    await arrive(f2, B.p, rel({ 11: 50, 15: 20, 19: 60 }));                       // le relevé de départ arrive en retard (morceau UDP retardé)
    await arrive(f2, B.p, rel({ 11: 53, 15: 20, 19: 60 }));                       // 1 vraie vente de plus
    ph = await photo(B.p);
    ok(2, "un vieux relevé arrivé en retard, puis 1 vente : 3 ventes en tout (pas 5)", ph.ventes === 3, { ventes: ph.ventes, evenements: ph.ev.filter(c => c === "COUNTERS_DOWN").length + " « compteurs en baisse »" });
    await B.ctx.close();

    console.log("-- 2d. Double appui sur « Terminer » (chargement validé deux fois)");
    const f3 = monde({ lots: { 11: 0, 15: 0, 19: 0 } });
    const C = await appareil(f3, "C", { tel: true });
    const it = await C.p.evaluate(() => BA.Actions.startIntervention(1));
    await C.p.evaluate(i => BA.Actions.applyInventory(i, { 11: 0, 15: 0, 19: 0 }), it);
    await C.p.evaluate(i => BA.Actions.applyRemoval(i, [], "none"), it);
    const r1 = await C.p.evaluate(i => BA.Actions.applyLoad(i, { 11: 5, 15: 5, 19: 5 }, Date.now()), it);
    const r2 = await C.p.evaluate(i => BA.Actions.applyLoad(i, { 11: 5, 15: 5, 19: 5 }, Date.now()), it);
    await attendreEnvoi(C.p);
    ph = await photo(C.p);
    ok(2, "le 2e « Terminer » est refusé : 15 pains chargés, pas 30", r1 === true && r2 === false && ph.load === 3 && ph.stock[11] === 5 && ph.jour.l === 15, { r1, r2, ph });
    await C.ctx.close();
  }

  // =====================================================================================================
  if (run("4")) {
  console.log("\n== 4. PANNES");
    console.log("-- 4a. Ce qui s'est passé le 04/12 : relevé d'une autre machine (même boîtier), relevés effacés, puis la vraie machine revient");
    const fake = monde();
    const A = await appareil(fake, "A");
    await arrive(fake, A.p, rel({ 11: 500, 15: 200, 19: 600 }));               // la vraie machine (départ)
    await arrive(fake, A.p, rel({ 11: 50, 15: 20, 19: 60, 21: 5 }));            // le boîtier branché sur la machine du garage (même modèle, n° générique)
    const apresGarage = await photo(A.p);
    ok(4, "le relevé de l'autre machine n'est pas compté comme ventes (compteurs en baisse)", apresGarage.ventes === 0 && apresGarage.ev.includes("COUNTERS_DOWN"), apresGarage);
    ok(4, "…et il ne devient PAS le relevé de départ de la vraie machine (v5.38 : le départ reste r1)", apresGarage.base === "r1", apresGarage.base);
    ok(4, "…ni une copie « audits » (qui pourrait servir de départ plus tard)", !(fake.t.audits || []).some(a => a.machine_id === MID && Number(a.total_count) === 135), (fake.t.audits || []).map(a => a.total_count));
    await A.ctx.close();
    fake.t.device_reports = [];                                                   // nettoyage : relevés effacés (comme le 01/12 et le 03/12)
    const audGarage = (fake.t.audits || []).filter(a => a.machine_id === MID).map(a => a.total_count);
    const B = await appareil(fake, "B");                                         // le lendemain, un autre démarrage de l'appli
    await arrive(fake, B.p, rel({ 11: 501, 15: 200, 19: 600 }));                // la vraie machine : 1 seule vente de plus
    const ph = await photo(B.p);
    ok(4, `la vraie machine revient avec 1 vente de plus : 1 vente comptée (copies « audits » gardées : ${audGarage.join(", ")})`, ph.ventes === 1, { ventes: ph.ventes, valeur: ph.jour.r });
    await B.ctx.close();

    console.log("-- 4b. Relevé abîmé en route (contrôle G85 faux) puis relevé normal");
    const f2 = monde();
    const C = await appareil(f2, "C");
    await arrive(f2, C.p, rel({ 11: 50, 15: 20, 19: 60 }));
    const abime = rel({ 11: 99, 15: 20, 19: 60 }).replace(/G85\*[0-9A-F]+/, "G85*0000");
    await arrive(f2, C.p, abime);
    await arrive(f2, C.p, rel({ 11: 51, 15: 20, 19: 60 }));
    const p2 = await photo(C.p);
    ok(4, "le relevé abîmé n'est pas compté, le suivant donne 1 vente", p2.ventes === 1, p2.ventes);

    console.log("-- 4c. Réseau coupé pendant un retrait, revenu 2 minutes plus tard");
    f2.setOffline("C", true);
    const lot = await C.p.evaluate(() => BA.Store.get().machines[0].sels[2].lots[0].id);
    await C.p.evaluate(id => BA.Actions.removeBread(1, 19, [{ lotId: id, qty: 3 }], "old", ""), lot);
    const attente = await C.p.evaluate(() => BA.Store.pendingCount());
    f2.setOffline("C", false); await C.p.evaluate(() => BA.Store.flush()); await attendreEnvoi(C.p);
    const q19 = base(f2).data.machines[0].sels.find(x => x.n === 19).lots.reduce((a, l) => a + l.qty, 0);
    ok(4, "le retrait fait sans réseau est envoyé au retour (rien de perdu)", attente > 0 && q19 === 57, { attente, q19 });
    await C.ctx.close();
  }

  // =====================================================================================================
  if (run("6")) {
  console.log("\n== 6. ISOLATION DES SESSIONS");
    console.log("-- 6a. Déconnexion : que reste-t-il sur l'appareil ?");
    const fake = monde();
    const A = await appareil(fake, "A");
    await arrive(fake, A.p, rel({ 11: 50, 15: 20, 19: 60 }));
    await arrive(fake, A.p, rel({ 11: 55, 15: 20, 19: 60 }));
    await attendreEnvoi(A.p);
    // le vrai bouton « Se déconnecter » (v5.38 : il efface aussi la copie de l'appareil)
    await A.p.evaluate(() => document.getElementById("btn-logout").click()).catch(() => {});
    await sleep(2500);
    try { await A.p.goto(URL0 + "index.html"); } catch (e) { await sleep(1000); await A.p.goto(URL0 + "index.html"); }
    await A.p.waitForSelector("#login-email", { timeout: 20000 });
    const reste = await A.p.evaluate(async () => {
      const c = JSON.parse(localStorage.getItem("broodautomate-v5") || "null");
      const ca = c && c.main && c.main.daily ? Object.values(c.main.daily).reduce((a, d) => a + Object.values(d).reduce((b, r) => b + (r.r || 0), 0), 0) : 0;
      return { copie: !!c, ventesEnEuros: ca, machines: c && c.main ? c.main.machines.length : 0, cles: Object.keys(localStorage).filter(k => k.startsWith("broodautomate")) };
    });
    ok(6, "après « Se déconnecter », les chiffres de vente ne restent pas lisibles sur l'appareil", !reste.copie || reste.ventesEnEuros === 0, reste);
    await A.ctx.close();

    console.log("-- 6b. Relevé d'une AUTRE machine qui dit son n° de série (boîtier déplacé sans le dire)");
    const f2 = monde();
    f2.baState[0].data.machines[0].serial = "FAS-ESSAI0001";
    const B = await appareil(f2, "B");
    await arrive(f2, B.p, rel({ 11: 50, 15: 20, 19: 60 }, { serie: "ESSAI0001" }));
    await arrive(f2, B.p, rel({ 11: 900, 15: 20, 19: 60 }, { serie: "AUTRE0099" }));
    let ph = await photo(B.p);
    ok(6, "n° de série différent : rien compté, alerte « mauvaise machine »", ph.ventes === 0 && ph.ev.includes("BOX_WRONG"), ph);
    await B.ctx.close();

    console.log("-- 6c. Même modèle, n° générique (cas du garage) : l'appli peut-elle voir que ce n'est pas la même machine ?");
    const f3 = monde();
    const C = await appareil(f3, "C");
    await arrive(f3, C.p, rel({ 11: 500, 15: 200, 19: 600 }));
    await arrive(f3, C.p, rel({ 11: 520, 15: 200, 19: 600, 21: 7, 25: 9 }));   // l'autre machine a même plus de ventes (compteurs plus hauts)
    ph = await photo(C.p);
    ok(6, "relevé d'une autre machine aux compteurs plus hauts : pas compté comme ventes de cette machine", ph.ventes === 0, { ventes: ph.ventes, ev: ph.ev });
    await C.ctx.close();

    console.log("-- 6d. Un appareil dans un autre fuseau horaire (Portugal) traite une vente faite à 00 h 30 en Belgique");
    const f4 = monde();
    const D = await appareil(f4, "D", { tz: "Europe/Lisbon" });
    const t00 = new Date(); t00.setUTCHours(23, 30, 0, 0); if (t00.getTime() > Date.now()) t00.setUTCDate(t00.getUTCDate() - 1);
    await arrive(f4, D.p, rel({ 11: 50, 15: 20, 19: 60 }), { at: new Date(t00.getTime() - 2 * H).toISOString() });
    await arrive(f4, D.p, rel({ 11: 51, 15: 20, 19: 60 }), { at: t00.toISOString() });
    const jours = await D.p.evaluate(() => Object.keys(BA.Store.get().daily).filter(k => Object.values(BA.Store.get().daily[k]).some(r => r.s)));
    const bxl = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Brussels" }).format(t00);
    ok(6, `la vente de 00 h 30 (Belgique) est comptée le ${bxl}`, jours.length === 1 && jours[0] === bxl, { comptee: jours, belgique: bxl });
    await D.ctx.close();
  }

  // =====================================================================================================
  if (run("7")) {
  console.log("\n== 7. TRANSITIONS D'ÉTAT");
    console.log("-- 7a. Alerte technique active → archivée → supprimée : l'état de la machine suit-il ?");
    const fake = monde();
    const A = await appareil(fake, "A");
    const ev = await A.p.evaluate(() => BA.Store.update(s => {
      const e = BA.Model.addEvent(s, 1, "MACHINE_EVENT", { code: "E45", gr: "p", active: true, count: 1, title: "Ascenseur bloqué par un produit qui dépasse", key: "mE45|220414|1512", until: null, when: "14/04/2022 15:12" });
      if (e && typeof e === "object") e.level = "err";
      return e && e.id;
    }));
    const etatM = () => A.p.evaluate(() => { const s = BA.Store.get(), m = s.machines[0]; m.online = true; const st = BA.Model.stats(s, m).st; delete m.online;
      return { st, actives: s.events.filter(e => !e.resolved && !e.archived && !e.deleted).length }; });
    const e0 = await etatM();
    await A.p.evaluate(id => BA.Actions.archiveEvent(id, true), ev);
    const e1 = await etatM();
    await A.p.evaluate(id => BA.Actions.deleteEvents([id]), ev);
    const e2 = await etatM();
    ok(7, "alerte active : machine en « erreur » (normal)", e0.st === "error" && e0.actives === 1, e0);
    ok(7, "alerte ARCHIVÉE : plus dans les actives… et la machine n'est plus en « erreur »", e1.actives === 0 && e1.st !== "error", e1);
    ok(7, "alerte SUPPRIMÉE (corbeille) : la machine n'est plus en « erreur »", e2.st !== "error", e2);

    console.log("-- 7b. Remplir terminé : plus aucune étape possible, annuler ne change rien");
    const it = await A.p.evaluate(() => BA.Actions.startIntervention(1));
    await A.p.evaluate(i => BA.Actions.applyInventory(i, { 11: 60, 15: 60, 19: 60 }), it);
    await A.p.evaluate(i => BA.Actions.applyRemoval(i, [], "none"), it);
    await A.p.evaluate(i => BA.Actions.applyLoad(i, { 11: 2 }, Date.now()), it);
    const apres = await A.p.evaluate(i => ({ inv: BA.Actions.applyInventory(i, { 11: 0 }), rem: BA.Actions.applyRemoval(i, [], "none"), load: BA.Actions.applyLoad(i, { 11: 9 }, Date.now()),
      st: BA.Store.get().interventions.find(x => x.id === i).status, q: BA.Store.get().machines[0].sels[0].lots.reduce((a, l) => a + l.qty, 0) }), it);
    const ann = await A.p.evaluate(i => { BA.Actions.cancelIntervention(i); return BA.Store.get().interventions.find(x => x.id === i).status; }, it);
    ok(7, "après « Terminé » : inventaire, retrait et chargement refusés, stock inchangé (62)", apres.inv === false && apres.rem === false && apres.load === false && apres.q === 62 && apres.st === "done", apres);
    ok(7, "« Annuler » sur un Remplir terminé : il reste « terminé »", ann === "done", ann);
    const deux = await A.p.evaluate(() => { const a = BA.Actions.startIntervention(1), b = BA.Actions.startIntervention(1); return { a, b, ouverts: BA.Store.get().interventions.filter(x => x.status === "open").length }; });
    ok(7, "deux « Remplir » de suite sur la même machine : un seul ouvert", deux.a === deux.b && deux.ouverts === 1, deux);
    await A.ctx.close();
  }

  ok(0, "aucune erreur JavaScript dans les pages", errs.length === 0, errs.slice(0, 5));
  fs.writeFileSync(path.join(TESTS, "essais0612-resultats.json"), JSON.stringify({ duree_s: Math.round((Date.now() - T0) / 1000), resultats }, null, 1));
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTout est OK"); process.exit(ko ? 1 : 0);
})().catch(e => { console.error("ARRÊT :", e); process.exit(2); });
