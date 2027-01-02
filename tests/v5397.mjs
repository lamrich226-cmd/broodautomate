// Essais de la v5.39.7 — avant d'écrire « hist » (les jours passés, écrit sans contrôle de version), l'appareil vérifie que la base
// n'a pas changé depuis sa dernière lecture ; sinon il la relit d'abord. Ce qui doit être prouvé :
//   1. une correction faite ailleurs (ex. les retraits du 30/11 et du 06/12, corrigés dans la base le 16/12) n'est pas défaite par un
//      appareil resté endormi pendant un changement de jour ;
//   2. les ventes du soir d'un jour ne sont pas remplacées par la vieille copie d'un appareil endormi depuis l'après-midi ;
//   3. coût : aucune requête en plus pour une écriture ordinaire, une seule au changement de jour ;
//   4. deux appareils qui changent de jour en même temps : tout s'envoie, rien ne tourne en rond.
// et (2e défaut, même version) un vieux jour (plus de 2 jours) modifié sur un appareil n'était jamais envoyé : la signature de « hist »
// ne contient que les jours et histRev. Maintenant un vieux jour modifié voyage dans le présent (écrit d'un coup, avec contrôle de
// version) jusqu'à ce que l'historique, qui ne contient plus que des valeurs confirmées, le contienne ; « hist » écrit avec contrôle :
//   5. ventes d'un relevé traité plus de 2 jours après : dans la base, vues par les autres appareils ;
//   6. idem pendant qu'un autre appareil écrit : comptées UNE fois (avant, la copie de la base gardée par l'appareil était modifiée en même
//      temps que ses données : relue après le conflit, elle contenait déjà les ventes, refaites une 2e fois) ;
//   7. action faite hors ligne, envoyée 3 jours plus tard : arrive dans la base, une fois ;
//   8. aucune réécriture inutile des jours passés (écritures ordinaires : rien ; changement de jour : une fois, histRev inchangé) ;
//   9. deux appareils écrivent l'historique en même temps (l'un a des ventes en retard) : rien n'est écrasé.
// Vraie appli dans Chromium, faux Supabase, données inventées (aucune vraie donnée lue ni modifiée).
// node v5397.mjs <dossier du site> <dossier des captures>
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5397");
fs.mkdirSync(OUT, { recursive: true });
const TESTS = path.dirname(new URL(import.meta.url).pathname), NM = path.join(TESTS, "node_modules");
const LIB = {
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js": NM + "/@supabase/supabase-js/dist/umd/supabase.js",
  "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js": NM + "/chart.js/dist/chart.umd.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js": NM + "/xlsx/dist/xlsx.full.min.js"
};
const TY = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TY[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(res);
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ko = 0;
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c || x === undefined ? "" : "  → " + JSON.stringify(x).slice(0, 700))); if (!c) ko++; };
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const clone = o => JSON.parse(JSON.stringify(o));
const iso = t => new Date(t).toISOString();

// ---------- données inventées : jeudi 10 décembre 2026, 15:00 à Bruxelles (avant l'heure réelle : jetons du faux Supabase valables) ----------
const NOW = new Date("2026-12-10T15:00:00+01:00").getTime(), H = 3600000, DAY = 86400000, MIN = 60000;
const USERS = [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" }];
const jourBxl = t => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
const D1 = jourBxl(NOW - 10 * DAY), D2 = jourBxl(NOW - 4 * DAY), AUJ = jourBxl(NOW);
function journal() {
  const out = []; let i = 7000000;
  for (let d = 40; d >= 0; d--) for (let k = 0; k < 9; k++) {
    const t = NOW - d * DAY - (11 - k) * H - 7 * MIN; if (t > NOW) continue;
    const kk = k % 3 === 0 ? "load" : k % 3 === 1 ? "sale" : "rm";
    out.push({ t, b: kk === "sale" ? "sim" : "op", k: kk, n: 4, s: 11 + (k % 3), y: "gris", q: kk === "sale" ? 1 : 2, i: i++ });
  }
  return out;
}
function ventes() {
  const d = {};
  for (let k = 40; k >= 0; k--) d[jourBxl(NOW - k * DAY)] = { 4: { s: 20 + (k % 5), r: (20 + (k % 5)) * 3, l: 25, x: 2 + (k % 3), c: 30, y: { gris: 10 + (k % 4) } } };
  d[D1][4].x = 54; d[D2][4].x = 18;
  return d;
}
function etat() {
  const mk = (n, type, lots) => ({ n, cap: 6, type, price: 3, lots });
  return { v: 1, hv: 2, seq: 99000000, histRev: 5, real: { v: 5, created: NOW - 120 * DAY }, epoch: "essai5397", thr48: true, orders: [], applied: [], missions: [], moves: [],
    machines: [{ id: "FAS-539700004", num: 4, name: "Melrose", street: "Rue", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: null,
      sels: [mk(11, "gris", [{ id: 1, qty: 2, date: NOW - 20 * H }]), mk(12, "gris", [{ id: 2, qty: 1, date: NOW - 10 * H }])] }],
    events: [], journal: journal(), interventions: [], daily: ventes(),
    settings: { dayHour: 4, tempMax: 18, tempMin: 14, emptyPct: 0, thrHours: 48, salePrice: 3, fixedMonthly: 150, ecouteMin: 60, purchase: {} },
    customTypes: [], dayDecisions: {}, profileManual: {}, calendar: [] };
}
// base au format v5.37 (main + hist avec vieux mouvements) : rangée par l'appli au premier envoi
function base() {
  const s = etat(), cut = jourBxl(NOW - 2 * DAY), jcut = s.journal[s.journal.length - 101].i;
  const main = Object.assign({}, s, { daily: {}, journal: s.journal.filter(e => e.i > jcut), jcut, h: "v537|essai" });
  const days = {};
  Object.keys(s.daily).forEach(k => { if (k < cut) days[k] = s.daily[k]; else main.daily[k] = s.daily[k]; });
  return { main, hist: { sig: "v537|essai", days, jold: s.journal.filter(e => e.i <= jcut) } };
}
const nouveau = () => { const f = new FakeSupabase({ users: USERS }); const b = base();
  f.baState = [{ id: "main", version: 40, data: b.main, updated_at: iso(NOW - H) }, { id: "hist", version: 1, data: b.hist, updated_at: iso(NOW - H) }]; f.runV538Sql(); return f; };
const estJour = id => /^j\d{4}-\d{2}-\d{2}$/.test(id);
// correction faite dans la base, comme le SQL du 16/12 : chiffres, histRev + 1, signatures, et main.h = nouvelle signature de « hist »
function corriger(f) {
  const h = f.ba("hist"), m = f.ba("main"), rev = m.data.histRev, nrev = rev + 1, fin = new RegExp("\\|" + rev + "$");
  h.data = clone(h.data); h.data.days[D1][4].x = 0; h.data.days[D2][4].x = 0;
  const p = h.data.sig.split("|"); p[3] = String(nrev); h.data.sig = p.join("|"); h.version++;
  f.baState.filter(r => estJour(r.id)).forEach(r => { r.data = clone(r.data); r.data.sig = r.data.sig.replace(fin, "|" + nrev); r.version++; });
  m.data = clone(m.data);
  Object.keys(m.data.hp).forEach(k => { if (estJour(k)) m.data.hp[k] = m.data.hp[k].replace(fin, "|" + nrev); });
  m.data.histRev = nrev; m.data.h = h.data.sig; m.version++;
  f.broadcast("ba_state", "UPDATE", h, { id: "hist" });
  f.broadcast("ba_state", "UPDATE", m, { id: "main" });
}
const vue = f => Object.assign({}, clone(f.ba("hist").data.days || {}), clone(f.ba("main").data.daily || {}));   // ce que la base contient (le présent gagne, comme l'appli)
const xBase = f => { const d = vue(f); return [d[D1] && d[D1][4] ? d[D1][4].x : null, d[D2] && d[D2][4] ? d[D2][4].x : null]; };
const coherent = f => { const m = f.ba("main").data, h = f.ba("hist").data, js = f.baState.filter(r => estJour(r.id));
  return m.h === h.sig && js.every(r => m.hp[r.id] === r.data.sig); };
const versions = (f, dev) => f.requests.filter(q => q.device === dev && /ba_state\?select=version&id=eq\.main/.test(decodeURIComponent(q.url))).length;

(async () => {
  console.log("== 0. Fichiers");
  ok("version 5.40.1 partout (config, sw, index, operateur)", /version: "5\.40\.1"/.test(lire("js/config.js")) && /v5\.40\.1/.test(lire("sw.js")) && !/\?v=5\.(?:3\d\.\d+|40\.0)"/.test(lire("index.html") + lire("operateur.html")));
  const sr = lire("js/store-reel.js");
  ok("store-reel.js : avant d'écrire « hist », la base est relue si elle a changé ; « hist » écrit avec contrôle de version (refus : relu, puis on recommence)",
    /const vBase = await backend\.version\(\);\s*if \(vBase > base\.version\) \{ histAttente = null; await rebase\(vBase\); continue; \}\s*const rh = await backend\.saveHist\(histVer, sp\.hist\);\s*if \(!rh\.ok\) \{ histForce = true;/.test(sr)
    && /\.eq\("id", "hist"\)\.eq\("version", version\)/.test(sr));
  ok("store-reel.js : jours passés = valeurs confirmées, jour passé modifié ici aussi dans le présent ; copies séparées (pas les mêmes objets)",
    /function split\(s, archBase, partsBase, conf\)/.test(sr) && /split\(state, archCache, partsBase\(\), \{ hist: histCache, main: baseObj \}\)/.test(sr)
    && /Object\.assign\(\{\}, clone\(hist\.days\), o\.daily\)/.test(sr) && /function setHistCache\(h\) \{ histCache = h \? clone\(h\) : null; \}/.test(sr));
  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch(); const errs = [];
  async function appareil(fake, nom, tel) {
    const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: tel ? { width: 390, height: 844 } : { width: 1280, height: 860 }, isMobile: !!tel, hasTouch: !!tel });
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* ok */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, nom);
    await ctx.clock.setFixedTime(NOW);
    return ctx;
  }
  async function ouvrir(ctx, nom) {
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nom + " : " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/WebSocket|Failed to load resource|internetdisconnected/i.test(m.text())) errs.push(nom + " : " + m.text()); });
    await p.goto(URL0 + "index.html");
    const champ = await p.waitForSelector("#login-email, #app-nav button", { timeout: 25000, state: "attached" });
    if (await champ.evaluate(e => e.id === "login-email")) { await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go"); }
    await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" });
    await sleep(1500);
    return p;
  }
  const attendre = async (p, f, ms = 12000, arg) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await p.evaluate(f, arg).catch(() => false)) return true; await sleep(200); } return false; };
  const fini = p => attendre(p, () => BA.Store.pendingCount() === 0 && BA.Store.status().sync === "ok", 20000);
  const ecrire = async p => { await p.evaluate(() => BA.Store.update(s => { s.settings.essai = (s.settings.essai || 0) + 1; })); return fini(p); };   // vraie écriture de « main »
  const xApp = p => p.evaluate(([a, b]) => { const d = BA.Store.get().daily; return [d[a] && d[a][4] ? d[a][4].x : null, d[b] && d[b][4] ? d[b][4].x : null]; }, [D1, D2]);
  const cacher = (p, oui) => p.evaluate(v => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, oui);

  console.log("\n== 1. Correction faite ailleurs, appareil endormi pendant un changement de jour");
  {
    const f = nouveau();
    const cA = await appareil(f, "pc"), A = await ouvrir(cA, "pc");
    ok("départ : base rangée par l'appli, 54 et 18 dans l'historique", await ecrire(A) && JSON.stringify(xBase(f)) === "[54,18]" && coherent(f), xBase(f));
    const cZ = await appareil(f, "dort", true), Z = await ouvrir(cZ, "dort");
    await ecrire(Z);
    f.setOffline("dort", true);                                     // endormi : ni réseau ni temps réel
    corriger(f);
    ok("correction dans la base : 0 et 0, l'appareil ouvert le voit tout de suite", JSON.stringify(xBase(f)) === "[0,0]" && await attendre(A, ([a, b]) => { const d = BA.Store.get().daily; return d[a][4].x === 0 && d[b][4].x === 0; }, 12000, [D1, D2]));
    await cA.clock.setFixedTime(NOW + DAY); await ecrire(A);
    await cZ.clock.setFixedTime(NOW + DAY); f.setOffline("dort", false);
    const ok1 = await ecrire(Z);
    ok("réveillé après minuit (il envoie avant de relire) : la base garde 0 et 0, signatures cohérentes", ok1 && JSON.stringify(xBase(f)) === "[0,0]" && coherent(f), { ok1, x: xBase(f) });
    ok("…et l'appareil réveillé a maintenant 0 et 0 en mémoire", JSON.stringify(await xApp(Z)) === "[0,0]", await xApp(Z));
    await cA.close(); await cZ.close();
  }

  console.log("\n== 2. Ventes du soir : un appareil endormi depuis l'après-midi ne les remplace pas");
  {
    const f = nouveau();
    const cA = await appareil(f, "pc2"), A = await ouvrir(cA, "pc2");
    await ecrire(A);
    const cZ = await appareil(f, "dort2", true), Z = await ouvrir(cZ, "dort2");
    await ecrire(Z);
    const s0 = f.ba("main").data.daily[AUJ][4].s;
    f.setOffline("dort2", true);                                    // endormi depuis 15:00
    await cA.clock.setFixedTime(NOW + 5 * H);                       // 20:00 : 5 ventes du soir, sur l'appareil resté ouvert
    await A.evaluate(() => BA.Store.update(s => { for (let k = 0; k < 5; k++) BA.Model.addDaily(s, Date.now(), 4, { s: 1, r: 3 }); }));
    await fini(A);
    ok("20:00 : 5 ventes du soir enregistrées par l'appareil ouvert (" + (s0 + 5) + " ce jour-là)", f.ba("main").data.daily[AUJ][4].s === s0 + 5, f.ba("main").data.daily[AUJ][4]);
    await cA.clock.setFixedTime(NOW + 3 * DAY - 7 * H);             // 3 jours plus tard, 08:00 : ce jour passe dans l'historique
    await ecrire(A);
    ok("3 jours plus tard : le jour passe dans l'historique avec ses ventes du soir", f.ba("hist").data.days[AUJ] && f.ba("hist").data.days[AUJ][4].s === s0 + 5 && vue(f)[AUJ][4].s === s0 + 5, f.ba("hist").data.days[AUJ]);
    await cZ.clock.setFixedTime(NOW + 3 * DAY - 6 * H); f.setOffline("dort2", false);
    const ok2 = await ecrire(Z);
    const apres = vue(f)[AUJ] ? vue(f)[AUJ][4].s : null;
    ok("l'appareil endormi se réveille : les ventes du soir restent (" + apres + "), rien n'est remplacé par sa vieille copie", ok2 && apres === s0 + 5 && coherent(f), { ok2, apres, attendu: s0 + 5 });
    ok("…et il voit lui aussi les ventes du soir", await Z.evaluate(k => BA.Store.get().daily[k][4].s, AUJ) === s0 + 5);
    await cA.close(); await cZ.close();
  }

  console.log("\n== 3. Coût : requêtes en plus");
  {
    const f = nouveau();
    const cB = await appareil(f, "cout"), B = await ouvrir(cB, "cout");
    await ecrire(B); await sleep(800);
    await cacher(B, true);                                          // caché : aucune relecture, seules les requêtes de l'envoi comptent
    await sleep(500);
    let v0 = versions(f, "cout");
    await ecrire(B); await ecrire(B); await ecrire(B); await sleep(800);
    const ordinaire = versions(f, "cout") - v0;
    ok("3 écritures ordinaires (même jour) : aucune requête « version » en plus (" + ordinaire + ")", ordinaire === 0, ordinaire);
    const n0 = Object.keys(f.ba("hist").data.days).length;
    v0 = versions(f, "cout");
    await cB.clock.setFixedTime(NOW + DAY); const ok3 = await ecrire(B); await sleep(800);
    const jour = versions(f, "cout") - v0;
    ok("changement de jour : une seule petite requête en plus (" + jour + "), et le jour passe bien dans l'historique", ok3 && jour === 1 && Object.keys(f.ba("hist").data.days).length === n0 + 1, { ok3, jour, n0, n: Object.keys(f.ba("hist").data.days).length });
    await cacher(B, false);
    await cB.close();
  }

  console.log("\n== 4. Deux appareils qui changent de jour en même temps");
  {
    const f = nouveau();
    const cA = await appareil(f, "a"), A = await ouvrir(cA, "a");
    await ecrire(A);
    const cB = await appareil(f, "b", true), B = await ouvrir(cB, "b");
    await ecrire(B); await sleep(1000);
    const n0 = Object.keys(f.ba("hist").data.days).length, v0 = f.ba("main").version;
    await cA.clock.setFixedTime(NOW + DAY); await cB.clock.setFixedTime(NOW + DAY);
    await Promise.all([A, B].map(p => p.evaluate(() => BA.Store.update(s => { s.settings.essai = (s.settings.essai || 0) + 1; }))));
    const fA = await fini(A), fB = await fini(B);
    await sleep(1500);
    const essai = f.ba("main").data.settings.essai;
    ok("les deux envois passent (rien en attente), les deux écritures sont gardées (compteur 2 → 4)", fA && fB && f.ba("main").version >= v0 + 2 && essai === 4, { fA, fB, v: f.ba("main").version - v0, essai });
    ok("historique : un jour de plus, signatures cohérentes, chiffres intacts", Object.keys(f.ba("hist").data.days).length === n0 + 1 && coherent(f) && JSON.stringify(xBase(f)) === "[54,18]", { n0, n: Object.keys(f.ba("hist").data.days).length, x: xBase(f) });
    const vA = await A.evaluate(() => BA.Store._stable(BA.Store.get().daily)), vB = await B.evaluate(() => BA.Store._stable(BA.Store.get().daily));
    ok("les deux appareils ont les mêmes ventes par jour", vA === vB);
    await cA.close(); await cB.close();
  }

  console.log("\n== 5. Ventes d'un relevé traité plus de 2 jours après (jour déjà dans l'historique)");
  const OD = jourBxl(NOW - 4 * DAY);
  {
    const f = nouveau();
    const cA = await appareil(f, "r1"), A = await ouvrir(cA, "r1");
    await ecrire(A);
    const s0 = f.ba("hist").data.days[OD][4].s, rev0 = f.ba("main").data.histRev;
    await A.evaluate(t => BA.Store.update(s => { BA.Model.addDaily(s, t, 4, { s: 7, r: 21 }); }), NOW - 4 * DAY + H);
    await fini(A); await sleep(800);
    ok("7 ventes du " + OD + " (relevé en retard) : dans la base (" + vue(f)[OD][4].s + ", par le présent), histRev inchangé, signatures cohérentes",
      vue(f)[OD][4].s === s0 + 7 && f.ba("main").data.daily[OD] && f.ba("main").data.histRev === rev0 && coherent(f), { base: vue(f)[OD][4].s, attendu: s0 + 7, rev: f.ba("main").data.histRev });
    await cA.clock.setFixedTime(NOW + DAY); await ecrire(A); await sleep(500); await ecrire(A);
    ok("au changement de jour suivant, le jour passe dans l'historique avec ses 7 ventes et quitte le présent", f.ba("hist").data.days[OD][4].s === s0 + 7 && !f.ba("main").data.daily[OD] && vue(f)[OD][4].s === s0 + 7 && coherent(f),
      { hist: f.ba("hist").data.days[OD][4].s, present: !!f.ba("main").data.daily[OD] });
    const cB = await appareil(f, "r2", true); await cB.clock.setFixedTime(NOW + DAY); const B = await ouvrir(cB, "r2");
    ok("un autre appareil qui s'ouvre les voit", await B.evaluate(k => BA.Store.get().daily[k][4].s, OD) === s0 + 7);
    await cA.close(); await cB.close();
  }

  console.log("\n== 6. Ventes en retard pendant qu'un autre appareil écrit : comptées une seule fois");
  {
    const f = nouveau();
    const cA = await appareil(f, "c1"), A = await ouvrir(cA, "c1");
    await ecrire(A);
    const cB = await appareil(f, "c2", true), B = await ouvrir(cB, "c2");
    await ecrire(B); await sleep(800);
    const s0 = f.ba("hist").data.days[OD][4].s;
    f.setOffline("c1", true);
    await A.evaluate(t => BA.Store.update(s => { BA.Model.addDaily(s, t, 4, { s: 7, r: 21 }); }), NOW - 4 * DAY + H);
    await ecrire(B);                                               // l'autre appareil écrit avant que celui-ci envoie
    f.setOffline("c1", false);
    const okA = await fini(A); await sleep(1000);
    await B.evaluate(() => BA.Store.pull()); await sleep(800);
    const dbS = vue(f)[OD][4].s, aS = await A.evaluate(k => BA.Store.get().daily[k][4].s, OD), bS = await B.evaluate(k => BA.Store.get().daily[k][4].s, OD);
    ok("base, cet appareil et l'autre : " + s0 + " + 7 = " + (s0 + 7) + " (pas 7 de plus en double)", okA && dbS === s0 + 7 && aS === s0 + 7 && bS === s0 + 7, { okA, dbS, aS, bS, attendu: s0 + 7 });
    await cA.close(); await cB.close();
  }

  console.log("\n== 7. Action faite hors ligne, envoyée 3 jours plus tard");
  {
    const f = nouveau();
    const cA = await appareil(f, "h1", true), A = await ouvrir(cA, "h1");
    await ecrire(A);
    const cB = await appareil(f, "h2"), B = await ouvrir(cB, "h2");
    await ecrire(B); await sleep(800);
    const x0 = f.ba("main").data.daily[AUJ][4].x;
    f.setOffline("h1", true);
    await A.evaluate(() => BA.Store.update(s => { BA.Model.addDaily(s, s.now, 4, { x: 3 }); }));    // 3 retraits notés hors ligne
    await cB.clock.setFixedTime(NOW + 3 * DAY); await ecrire(B);                                   // 3 jours plus tard : ce jour passe dans l'historique
    ok("3 jours plus tard, le jour est dans l'historique (sans les 3 retraits pas encore envoyés)", f.ba("hist").data.days[AUJ] && vue(f)[AUJ][4].x === x0);
    await cA.clock.setFixedTime(NOW + 3 * DAY); f.setOffline("h1", false);
    const okA = await fini(A); await sleep(800);
    await B.evaluate(() => BA.Store.pull()); await sleep(800);
    const dbX = vue(f)[AUJ][4].x, bX = await B.evaluate(k => BA.Store.get().daily[k][4].x, AUJ);
    ok("envoyés en revenant : " + x0 + " + 3 = " + (x0 + 3) + " dans la base et sur l'autre appareil, une seule fois", okA && dbX === x0 + 3 && bX === x0 + 3 && coherent(f), { okA, dbX, bX, attendu: x0 + 3 });
    await cA.close(); await cB.close();
  }

  console.log("\n== 8. Aucune réécriture inutile des jours passés");
  {
    const f = nouveau();
    const cA = await appareil(f, "w1"), A = await ouvrir(cA, "w1");
    await ecrire(A); await sleep(800);
    const rev0 = f.ba("main").data.histRev, h0 = f.ba("hist").updated_at, p0 = JSON.stringify(f.baState.filter(r => estJour(r.id)).map(r => [r.id, r.version]));
    for (let k = 0; k < 5; k++) await ecrire(A);
    await A.evaluate(() => BA.Store.update(s => { BA.Model.addDaily(s, s.now, 4, { s: 2, r: 6 }); }));   // ventes d'aujourd'hui (pas un vieux jour)
    await fini(A); await sleep(800);
    ok("6 écritures ordinaires : jours passés pas réécrits, histRev inchangé, jours du journal pas réécrits",
      f.ba("hist").updated_at === h0 && f.ba("main").data.histRev === rev0 && JSON.stringify(f.baState.filter(r => estJour(r.id)).map(r => [r.id, r.version])) === p0,
      { hist: f.ba("hist").updated_at !== h0, rev: f.ba("main").data.histRev, rev0 });
    await cA.clock.setFixedTime(NOW + DAY); await ecrire(A); await sleep(800);
    ok("changement de jour : jours passés écrits une fois, histRev inchangé (pas de réécriture du journal)", f.ba("hist").updated_at !== h0 && f.ba("main").data.histRev === rev0 && coherent(f), { rev: f.ba("main").data.histRev, rev0 });
    await cA.close();
  }

  console.log("\n== 9. Deux appareils écrivent l'historique au même moment, l'un avec des ventes en retard : rien n'est écrasé");
  for (let essai = 0; essai < 3; essai++) {
    const f = nouveau();
    const cA = await appareil(f, "s1"), A = await ouvrir(cA, "s1");
    await ecrire(A);
    const cB = await appareil(f, "s2", true), B = await ouvrir(cB, "s2");
    await ecrire(B); await sleep(800);
    const s0 = vue(f)[OD][4].s, n0 = Object.keys(f.ba("hist").data.days).length;
    await cA.clock.setFixedTime(NOW + DAY); await cB.clock.setFixedTime(NOW + DAY);
    await Promise.all([
      A.evaluate(t => BA.Store.update(s => { BA.Model.addDaily(s, t, 4, { s: 7, r: 21 }); }), NOW - 4 * DAY + H),
      B.evaluate(() => BA.Store.update(s => { s.settings.essai = (s.settings.essai || 0) + 1; }))]);
    const fA = await fini(A), fB = await fini(B); await sleep(1200);
    for (const p of [A, B]) { await p.evaluate(() => BA.Store.pull()); }
    await sleep(1200);
    const db = vue(f)[OD][4].s, aS = await A.evaluate(k => BA.Store.get().daily[k][4].s, OD), bS = await B.evaluate(k => BA.Store.get().daily[k][4].s, OD);
    ok("essai " + (essai + 1) + " : 7 ventes en retard gardées une fois (base " + db + ", appareils " + aS + " et " + bS + "), un jour de plus dans l'historique",
      fA && fB && db === s0 + 7 && aS === s0 + 7 && bS === s0 + 7 && Object.keys(f.ba("hist").data.days).length === n0 + 1 && coherent(f), { fA, fB, db, aS, bS, attendu: s0 + 7 });
    await cA.close(); await cB.close();
  }

  ok("aucune erreur JavaScript", errs.length === 0, errs.slice(0, 5));
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nv5.39.7 : TOUT EST OK");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
