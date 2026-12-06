// Essai du 06/12/2026 — VITESSE et CHARGE (« mesurer d'abord ») : une flotte inventée de NB_M machines (32 par défaut, comme le projet),
// 60 jours de ventes, 7 jours de Remplir par machine, 400 alertes (le plafond de l'appli). Faux Supabase, données inventées.
// Mesure : taille des lignes main / hist / arch (brute et compressée), ouverture et pages sur un téléphone moyen (processeur ÷ 4),
// recalcul après une vente, requêtes envoyées par un tour « boîtiers » (toutes les 60 s) — requêtes N+1.
// NB_M=32 NODE_PATH=/opt/npm-tools/node_modules node charge0612.mjs ..
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || "..");
import zlib from "node:zlib";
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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LANGUES = (process.env.LANGUES || "fr,nl,en").split(",");
const NOW = new Date("2026-11-27T13:00:00+01:00").getTime(), H = 3600000, DAY = 86400000;
const USERS = [
  { id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" },
  { id: "99999999-2222-3333-4444-555555555555", email: "op@test.be", password: "Secret-456", meta: { role: "operator" } }];
const TYPES = ["gris", "blanc", "complet", "maya", "sandwich", "c900001", "c900002"];
function etatDeBase() {
  let id = 1;
  const machines = Array.from({ length: Number(process.env.NB_M || 32) }, (_, i) => i + 1).map(num => ({ id: "FAS-9000000" + num, num, street: "Rue inventée " + num, city: ["Antwerpen", "Mechelen", "Gent", "Lier", "Brussel"][num % 5], region: "vl",
    serial: "", door: num === 1, link: false, power: false, temp: num === 4 ? 21 : null,
    sels: [11, 12, 13, 15, 19, 21, 25, 29, 31, 35, 39, 41, 45, 49, 51, 55, 59, 61].map((n, i) => {
      const cap = 3 + (i % 3), type = TYPES[(i + num) % TYPES.length];
      const lots = num === 5 ? [] : [{ id: id++, qty: 1, date: NOW - (i % 4 === 0 ? 52 : 20) * H }, { id: id++, qty: Math.max(0, cap - 2), date: NOW - 6 * H }].filter(l => l.qty > 0);
      if (num === 3 && i === 2) lots.push({ id: id++, qty: 1, date: NOW - 30 * H, kept: true, keptAt: NOW - 3 * H });
      return { n, cap, type, price: 2.5 + (i % 3) * 0.5, lots };
    }) }));
  return { v: 1, hv: 2, seq: 9000, real: { v: 5, created: NOW - 70 * DAY }, epoch: "parcours", thr48: true, orders: [], applied: [], missions: [],
    machines, events: [], journal: [], interventions: [], moves: [], daily: {},
    settings: { dayHour: 4, tempMax: 18, tempMin: 14, emptyPct: 0, thrHours: 48, salePrice: 2.5, fixedMonthly: 150, ecouteMin: 60, purchase: {} },
    customTypes: [{ id: "c900001", name: "Pistolets" }, { id: "c900002", name: "Tijger wit" }], dayDecisions: {}, profileManual: {}, calendar: [] };
}
// 30 jours de ventes, toutes les sortes d'alertes et un Remplir en cours, faits PAR L'APPLI (BA.Model / BA.Actions)
async function remplirDonnees(p) {
  return p.evaluate(({ H, DAY, JOURS }) => {
    const M = BA.Model;
    BA.Store.update(s => {
      for (let d = Number(JOURS); d >= 1; d--) for (const m of s.machines) {
        if (m.num === 5 && d < 3) continue;                          // machine 5 : vide depuis 2 jours
        for (const sel of m.sels) { const free = sel.cap - M.qty(sel); if (free > 0) sel.lots.push({ id: s.seq++, qty: free, date: s.now - d * DAY - 5 * H }); }
        const avant = { door: m.door, power: m.power }; m.online = true; m.door = false; m.power = false;
        const n = 6 + ((m.num * 7 + d * 3) % 10);
        for (let k = 0; k < n; k++) M.sellOne(s, m, s.now - d * DAY + 7 * H + k * 50 * 60000);
        delete m.online; m.door = avant.door; m.power = avant.power;
      }
      const when = "25/11 11:00", t = s.now - 2 * H;
      const ev = [
        [1, "DOOR_OPEN", null], [2, "TYPE_EMPTY", { key: "type|sandwich", sels: [15, 25], type: "sandwich" }],
        [3, "OLD_BREAD", { key: "old|3|11", lotDate: s.now - 52 * H, qty: 1, sel: 11, type: "gris" }],
        [4, "FAS_ERROR", { code: "45", count: 2, expl: "Ascenseur bloqué par un produit qui dépasse", key: "fas|45|54", sol: "Vérifier le produit", sous: "54", title: "Ascenseur bloqué", until: s.now + DAY, when }],
        [4, "MACHINE_EVENT", { active: true, code: "EGS", count: 1, expl: "Porte ouverte", gr: "EG", key: "eva|EGS", title: "Porte ouverte", until: null, when }],
        [2, "POWER_LOG", { key: "pow|1", off: "26/11 03:10", on: "26/11 03:40" }], [3, "PRICE_CHANGED", { from: 2.5, key: "prix|3|12", sel: 12, to: 3, type: "blanc" }],
        [1, "READ_FIRST", { key: "first|1", total: 1234 }], [1, "SEL_EMPTY", { sel: 13, type: "maya" }],
        [2, "SELS_FROM_MACHINE", { key: "sels|2", msg: "2 sélections ajoutées d'après la machine", total: 2 }],
        [3, "STOCK_GAP", { gained: 2, key: "gap|3", lost: 1 }], [4, "STOCK_UNKNOWN", { sels: [11, 12] }], [5, "MACHINE_EMPTY", null],
        [1, "BOX_FAIL", { msg: "Lecture impossible" }], [2, "BOX_SILENT", { msg: "Aucune nouvelle depuis 3 h", when }]];
      ev.forEach(([num, code, data]) => { try { const e = M.addEvent(s, num, code, data || undefined); if (e && typeof e === "object") e.t = t; } catch (x) { console.error("addEvent " + code + " : " + x.message); } });
    });
    try { BA.Actions.startIntervention(2); } catch (x) { console.error("startIntervention : " + x.message); }
    const s = BA.Store.get();
    return { ventes: s.journal.filter(e => e.k === "sale").length, alertes: s.events.length, interventions: s.interventions.length };
  }, { H, DAY, JOURS: process.env.JOURS || 60 });
}

// 7 jours de Remplir par machine (copiés d'un VRAI Remplir fait par l'appli) et 400 alertes réglées (plafond de l'appli)
async function remplirEtAlertes(p) {
  return p.evaluate(({ H, DAY }) => {
    const it0 = BA.Actions.startIntervention(1);
    const m1 = BA.Store.get().machines[0], counts = {}, loads = {};
    m1.sels.forEach(x => { counts[x.n] = BA.Model.qty(x); loads[x.n] = 1; });
    BA.Actions.applyInventory(it0, counts); BA.Actions.applyRemoval(it0, [], "none"); BA.Actions.applyLoad(it0, loads, Date.now() - 2 * H);
    const modele = JSON.parse(JSON.stringify(BA.Store.get().interventions.find(x => x.id === it0)));
    BA.Store.update(s => {
      for (const m of s.machines) for (let d = 1; d <= 7; d++) {
        const c = JSON.parse(JSON.stringify(modele)); c.id = s.seq++; c.num = m.num; c.start = s.now - d * DAY + 8 * H; c.end = c.start + 20 * 60000; c.invAt = c.start + 5 * 60000; c.seen = c.end;
        c.delivery = c.start - 3 * H; c.deliveries = [c.delivery]; s.interventions.push(c);
      }
      s.interventions.sort((a, b) => b.start - a.start);
      const codes = ["DOOR_OPEN", "STOCK_GAP", "TYPE_EMPTY", "OLD_BREAD"];
      for (let i = 0; i < 2000 && s.events.length < 400; i++) { const m = s.machines[i % s.machines.length]; const e = BA.Model.addEvent(s, m.num, codes[i % 4], { key: "k" + i, lost: 1, gained: 0 }); if (e && typeof e === "object") { e.resolved = true; e.resolvedAt = s.now - (i % 7) * DAY; } }
    });
    const s = BA.Store.get();
    return { remplir: s.interventions.length, alertes: s.events.length, ouverts: s.interventions.filter(x => x.status === "open").length };
  }, { H, DAY });
}

(async () => {
  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch();
  let etat = etatDeBase();
  async function appareil(o) {
    const fake = new FakeSupabase({ users: USERS });
    if (o.rows) fake.baState = JSON.parse(JSON.stringify(o.rows)); else fake.baState = [{ id: "main", version: 3, data: JSON.parse(JSON.stringify(etat)), updated_at: new Date(NOW).toISOString() }];
    const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: o.tel ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: o.tel, hasTouch: o.tel });
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* ok */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, "perf");
    await ctx.clock.setFixedTime(NOW);
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
    if (o.cpu) { const c = await ctx.newCDPSession(p); await c.send("Emulation.setCPUThrottlingRate", { rate: o.cpu }); }
    await p.goto(URL0 + o.page);
    await p.waitForSelector("#login-email", { timeout: 20000 });
    await p.fill("#login-email", o.page === "index.html" ? "amor@test.be" : "op@test.be"); await p.fill("#login-pass", o.page === "index.html" ? "Secret-123" : "Secret-456");
    const t0 = Date.now(); await p.click("#login-go");
    await p.waitForSelector("#app-nav button", { timeout: 120000, state: "attached" });
    const tOuv = Date.now() - t0;
    return { p, ctx, fake, errs, tOuv };
  }
  // 1) préparer les données (dans une page admin) puis laisser l'appli les enregistrer (séparation main / hist)
  const t0 = Date.now();
  const prep = await appareil({ page: "index.html", tel: false });
  const info = await remplirDonnees(prep.p);
  Object.assign(info, await remplirEtAlertes(prep.p));
  await sleep(6000);
  for (let k = 0; k < 40 && await prep.p.evaluate(() => BA.Store.pendingCount()) > 0; k++) await sleep(500);
  const rows = prep.fake.baState;
  const taille = rows.map(r => { const j = JSON.stringify(r.data); return r.id + " " + Math.round(j.length / 1024) + " Ko (compressé " + Math.round(zlib.gzipSync(j).length / 1024) + " Ko)"; }).join(", ");
  const mainJ = JSON.parse(JSON.stringify(rows.find(r => r.id === "main").data));
  const parts = Object.entries(mainJ).map(([k, v]) => [k, JSON.stringify(v).length]).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, n]) => k + " " + Math.round(n / 1024) + " Ko");
  console.log("main, les plus gros morceaux : " + parts.join(", "));
  console.log("données : " + JSON.stringify(info) + " — préparées en " + Math.round((Date.now() - t0) / 1000) + " s ; lignes enregistrées : " + taille);
  await prep.ctx.close();
  // 2) ouvrir avec ces lignes, mesurer chaque page (téléphone, processeur ralenti ×4 pour imiter un téléphone moyen)
  const PAGES = { "index.html": ["dashboard", "details", "products", "order", "stats", "history", "alerts", "technique", "settings"], "operateur.html": ["dashboard", "todo", "fill", "alerts", "details", "products", "history", "missions"] };
  for (const page of Object.keys(PAGES)) {
    const { p, ctx, errs, tOuv } = await appareil({ page, tel: true, rows, cpu: 4 });
    const res = [];
    for (const id of PAGES[page]) {
      const ms = await p.evaluate(async v => { const a = performance.now(); BA.Shell.go(v); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - a); }, id);
      res.push(id + " " + ms + " ms"); await sleep(300);
    }
    // une vente qui arrive : temps de recalcul + nouveau rendu
    const vente = await p.evaluate(async () => { const a = performance.now(); BA.Store.update(s => { const m = s.machines[0]; m.online = true; BA.Model.sellOne(s, m, s.now); delete m.online; }); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - a); });
    console.log((page === "index.html" ? "admin" : "opérateur") + " téléphone (processeur ÷4) : ouverture " + tOuv + " ms ; " + res.join(" · ") + " ; une vente → " + vente + " ms" + (errs.length ? " ; ERREURS " + errs.join(" | ").slice(0, 300) : ""));
    await ctx.close();
  }
  {
    const fake = new FakeSupabase({ users: USERS, boitiers: true });
    fake.baState = JSON.parse(JSON.stringify(rows));
    const ms = rows.find(r => r.id === "main").data.machines;
    ms.forEach((m, i) => fake.t.devices.push({ id: "d" + String(i).padStart(7, "0") + "-0000-0000-0000-000000000000", name: "Boîtier " + m.num, machine_id: m.id, key_hash: String(i).padStart(64, "0"),
      last_seen: new Date(NOW - 60000).toISOString(), created_at: "2026-10-27T10:00:00Z", info: { fw: "1.7.0 1NCE UDP", mode: 0, stok: true, st: "ok", hb: 30, rd: 60, lok: Math.floor((NOW - 60000) / 1000) } }));
    fake.t.machines = ms.map(m => ({ id: m.id, name: m.street, city: m.city, serial: null, model: null, status: "unknown", temp_c: null, last_seen: null, created_at: "2026-10-27T10:00:00Z" }));
    const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: { width: 1366, height: 900 } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, "n1");
    const p = await ctx.newPage();
    await p.goto(URL0 + "index.html"); await p.waitForSelector("#login-email", { timeout: 20000 });
    await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go");
    await p.waitForSelector("#app-nav button", { timeout: 120000, state: "attached" }); await sleep(6000);
    fake.requests = [];
    await p.evaluate(() => BA.Boitiers.refresh(true)); await sleep(1500);
    const req = fake.requests.map(r => r.method + " " + r.url.split("?")[0]);
    const compte = {}; req.forEach(u => { compte[u] = (compte[u] || 0) + 1; });
    console.log("un tour « boîtiers » (toutes les 60 s, par appareil ouvert) avec " + ms.length + " machines : " + req.length + " requêtes — " + JSON.stringify(compte));
    fake.requests = [];
    await p.evaluate(() => BA.Store.pull()); await sleep(500);
    console.log("vérification « quelle version ? » (toutes les 60 s) : " + fake.requests.length + " requête(s)");
    await ctx.close();
  }
  await browser.close(); srv.close(); process.exit(0);
})().catch(e => { console.error("ARRÊT :", e); process.exit(1); });
