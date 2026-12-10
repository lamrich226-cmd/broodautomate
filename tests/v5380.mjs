// Essais de la v5.38 — (1) les vieilles alertes et le journal sont rangés hors de « main » (alertes « evts », journal par
// jour « jAAAA-MM-JJ », 62 jours gardés) ; (2) rien n'est téléchargé quand l'appli est cachée, une seule requête pour les
// relevés de toutes les machines ; (3) seuls les CHANGEMENTS de « main » sont téléchargés (avec contrôle d'empreinte).
// Ce qui doit être prouvé : rien ne change à l'écran ni en mémoire (mêmes alertes, même journal, mêmes ventes par jour),
// rien ne se perd (appareil neuf, deux appareils qui écrivent en même temps, démarrage sans réseau, ancienne version,
// changement abîmé ou manquant), et on télécharge beaucoup moins.
// Vraie appli dans Chromium, faux Supabase, données inventées (aucune vraie donnée lue ni modifiée).
// node v5380.mjs <dossier du site> <dossier des captures>      (SEUL=1,4 : seulement ces parties)
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import vm from "node:vm";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5380");
fs.mkdirSync(OUT, { recursive: true });
const SEUL = process.env.SEUL || ""; const run = n => !SEUL || SEUL.split(",").includes(String(n));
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
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c || x === undefined ? "" : "  → " + JSON.stringify(x).slice(0, 900))); if (!c) ko++; };
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- données inventées : mardi 1er décembre 2026, 13:00 à Bruxelles ----------
// (avant l'heure réelle : les jetons de connexion du faux Supabase, datés de l'heure réelle, restent valables dans la page)
const NOW = new Date("2026-12-01T13:00:00+01:00").getTime(), H = 3600000, DAY = 86400000, MIN = 60000;
const USERS = [
  { id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" },
  { id: "99999999-2222-3333-4444-555555555555", email: "op@test.be", password: "Secret-456", meta: { role: "operator" } }];
const jourBxl = t => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
// alertes : la plus récente d'abord (comme dans l'appli). Catégories : actives, réglées récemment, réglées anciennes,
// archivées anciennes, à la corbeille (dont une de plus de 30 jours : effacée pour de bon à l'ouverture), archivées récentes.
function alertes() {
  const out = []; let id = 9900000;
  const add = (o) => out.push(Object.assign({ id: id--, num: o.num || 3, code: o.code || "FAS_ERROR", cat: o.cat || "tech", level: "w", key: "k" + id, data: { msg: "panne inventée " + id }, resolved: false, resolvedAt: null, archived: false }, o.x));
  for (let k = 0; k < 6; k++) add({ x: { t: NOW - k * 9 * H } });                                                    // actives, dont certaines de plus de 2 jours
  for (let k = 0; k < 25; k++) add({ num: k % 2 ? 3 : 7, x: { t: NOW - 30 * H - k * H, resolved: true, resolvedAt: NOW - 20 * H - k * H } });   // réglées depuis moins de 2 jours
  for (let k = 0; k < 45; k++) add({ num: k % 2 ? 3 : 7, cat: k % 3 ? "tech" : "stock", x: { t: NOW - 3 * DAY - k * DAY, resolved: true, resolvedAt: NOW - 3 * DAY - k * DAY + 2 * H } });   // réglées anciennes
  for (let k = 0; k < 12; k++) add({ x: { t: NOW - 4 * DAY - k * 2 * DAY, archived: true } });                       // archivées anciennes (pas réglées)
  for (let k = 0; k < 8; k++) add({ x: { t: NOW - 10 * DAY - k * DAY, resolved: true, resolvedAt: NOW - 10 * DAY - k * DAY, archived: true, deleted: NOW - 3 * DAY - k * 3 * DAY } });   // corbeille (3 à 24 jours)
  add({ x: { t: NOW - 50 * DAY, resolved: true, resolvedAt: NOW - 50 * DAY, archived: true, deleted: NOW - 35 * DAY } });   // corbeille depuis 35 jours : effacée à l'ouverture
  for (let k = 0; k < 4; k++) add({ x: { t: NOW - 5 * H - k * H, archived: true } });                               // archivées récentes
  return out;
}
// journal : 70 jours, 9 mouvements par jour (ventes, chargements, retraits), du plus ancien au plus récent
function journal() {
  const out = []; let i = 7000000;
  for (let d = 70; d >= 0; d--) for (let k = 0; k < 9; k++) {
    const t = NOW - d * DAY - (11 - k) * H - 7 * MIN;
    if (t > NOW) continue;
    const kk = k % 3 === 0 ? "load" : k % 3 === 1 ? "sale" : "rm";
    out.push({ t, b: kk === "sale" ? "sim" : "op", k: kk, n: k % 2 ? 3 : 7, s: 11 + (k % 3), y: "gris", q: kk === "sale" ? 1 : 2, i: i++ });
  }
  return out;
}
// ventes par jour : 70 jours, 2 machines
function ventesParJour() {
  const d = {};
  for (let k = 70; k >= 0; k--) d[jourBxl(NOW - k * DAY)] = { 3: { s: 10 + (k % 7), r: (10 + (k % 7)) * 3, l: 12, x: 1, c: 0, y: { gris: 6 + (k % 5) } }, 7: { s: 4 + (k % 3), r: (4 + (k % 3)) * 3, l: 5, x: 0, c: 0 } };
  return d;
}
const EVS = alertes(), JOUR = journal(), DAILY = ventesParJour();
const J_MIN = NOW - 62 * DAY;
function etat() {
  const mk = (n, type, lots) => ({ n, cap: 6, type, price: 3, lots });
  return { v: 1, hv: 2, seq: 99000000, real: { v: 5, created: NOW - 120 * DAY }, epoch: "essai5380", thr48: true, orders: [], applied: [], missions: [], moves: [],
    machines: [
      { id: "FAS-538000003", num: 3, name: "Gare", street: "Rue 3", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: null, sels: [
        mk(11, "gris", [{ id: 1, qty: 2, date: NOW - 20 * H }]), mk(12, "gris", [{ id: 2, qty: 1, date: NOW - 10 * H }]), mk(13, "blanc", [])] },
      { id: "FAS-538000007", num: 7, name: "Place", street: "Rue 7", city: "Lier", region: "vl", serial: "", door: false, link: false, power: false, temp: null, sels: [
        mk(11, "gris", [{ id: 3, qty: 3, date: NOW - 6 * H }]), mk(12, "blanc", [{ id: 4, qty: 2, date: NOW - 6 * H }])] }],
    events: clone(EVS), journal: clone(JOUR), interventions: [], daily: clone(DAILY),
    settings: { dayHour: 4, tempMax: 18, tempMin: 14, emptyPct: 0, thrHours: 48, salePrice: 3, fixedMonthly: 150, ecouteMin: 60, purchase: {} },
    customTypes: [], dayDecisions: {}, profileManual: {}, calendar: [] };
}
// Base au format de la v5.37 : « main » (le présent, avec TOUTES les alertes) + « hist » (jours passés et vieux mouvements « jold »)
function base537() {
  const s = etat(), cut = jourBxl(NOW - 2 * DAY);
  const jcut = s.journal[s.journal.length - 101].i;                // les 100 derniers mouvements restent dans le présent
  const main = Object.assign({}, s, { daily: {}, journal: s.journal.filter(e => e.i > jcut), jcut, h: "v537|essai" });
  const days = {};
  Object.keys(s.daily).forEach(k => { if (k < cut) days[k] = s.daily[k]; else main.daily[k] = s.daily[k]; });
  return { main, hist: { sig: "v537|essai", days, jold: s.journal.filter(e => e.i <= jcut) }, jcut };
}
const B537 = base537();
// ce que la v5.38 doit ranger
const evFin = e => Math.max(Number(e.resolvedAt) || 0, typeof e.deleted === "number" ? e.deleted : 0, Number(e.t) || 0);
const PURGEE = EVS.find(e => e.deleted && NOW - e.deleted >= 30 * DAY).id;
const EVS_APRES = EVS.filter(e => e.id !== PURGEE);
const ATT_EVTS = EVS_APRES.filter(e => (e.resolved || e.archived || e.deleted) && evFin(e) < NOW - 2 * DAY).map(e => e.id);
const ATT_JOUR = JOUR.filter(e => e.t >= J_MIN);                                 // 62 jours gardés (comme avant)
const ATT_RANGES = ATT_JOUR.filter(e => e.i <= B537.jcut);

// ---------- relevés inventés (format Power Lift, vrai contrôle G85) ----------
const ctxP = { console }; ctxP.window = ctxP; vm.createContext(ctxP);
vm.runInContext("var BA = window.BA = {};", ctxP);
vm.runInContext(lire("js/evadts-parser.js"), ctxP);
const P = vm.runInContext("BA.EvaDts", ctxP);
const { scenario } = await import(path.join(ROOT, "lilygo/essais/releves_inventes.mjs"));
const { releve: fabriquer } = scenario(P);
const rel = (serie, ventes) => fabriquer({ serie, ventes, carte: 0, lectures: 100, evenements: [], erreurs: [], coupures: 0, temps: [] });

// vue d'ensemble de la mémoire d'un appareil (empreintes) : alertes, journal, ventes par jour, Remplir, stock
const VUE = `(() => { const S = BA.Store, s = S.get(), tri = (l, k) => l.slice().sort((a, b) => (Number(a[k]) || 0) - (Number(b[k]) || 0));
  const m = s.machines.map(x => ({ num: x.num, id: x.id, sels: x.sels.map(y => ({ n: y.n, type: y.type, lots: y.lots.map(l => ({ id: l.id, qty: l.qty, date: l.date })) })) }));
  return { nEv: s.events.length, ev: S._empreinte(S._stable(tri(s.events, "id"))), ordreEv: s.events.map(e => e.id).join(","), nJ: s.journal.length, j: S._empreinte(S._stable(tri(s.journal, "i"))),
    d: S._empreinte(S._stable(s.daily)), it: S._empreinte(S._stable(tri(s.interventions, "id"))), m: S._empreinte(S._stable(m)), seq: s.seq }; })()`;

(async () => {
  console.log("== 0. Fichiers");
  ok("version 5.39.0 partout (config, sw, index, operateur)", /version: "5\.39\.0"/.test(lire("js/config.js")) && /v5\.39\.0/.test(lire("sw.js")) && !/\?v=5\.37\./.test(lire("index.html") + lire("operateur.html")) && /\?v=5\.39\.0/.test(lire("operateur.html")));
  const sr = lire("js/store-reel.js"), sq = lire("supabase/v538.sql");
  ok("store-reel.js : parties rangées (evts, jours), réunion à trois, changements de main avec empreinte", /function splitParts\(/.test(sr) && /function merge3\(/.test(sr) && /function diffVal\(/.test(sr) && /function empreinte\(/.test(sr) && /async function lireMain\(/.test(sr));
  ok("supabase/v538.sql : table ba_main_diffs (lecture et ajout seulement), ménage, règles opérateur", /create table if not exists public\.ba_main_diffs/.test(sq) && !/for (update|delete|all) to authenticated[^;]*ba_main_diffs/.test(sq) && /ba-journal-menage/.test(sq) && (sq.match(/create policy "pas_operateur/g) || []).length === 8);
  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch(); const errs = [];
  async function appareil(fake, nom, o = {}) {
    const tel = !!o.tel;
    const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: o.tz || "Europe/Brussels", viewport: tel ? { width: 390, height: 844 } : { width: 1280, height: 860 }, isMobile: tel, hasTouch: tel });
    await ctx.addInitScript(() => { try { if (localStorage.getItem("ba_mv_3di") === null) localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* ok */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, nom);
    await ctx.clock.setFixedTime(o.now || NOW);
    return ctx;
  }
  async function ouvrir(ctx, nom, page, o = {}) {
    const p = o.page || await ctx.newPage(); if (!o.page) p.on("pageerror", e => errs.push(nom + " : " + e.message));
    await p.goto(URL0 + (page || "index.html"));
    const champ = await p.waitForSelector("#login-email, #app-nav button", { timeout: 25000, state: "attached" });
    if (await champ.evaluate(e => e.id === "login-email")) {
      const op = page === "operateur.html";
      await p.fill("#login-email", op ? "op@test.be" : "amor@test.be"); await p.fill("#login-pass", op ? "Secret-456" : "Secret-123"); await p.click("#login-go");
    }
    await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" });
    await sleep(1200);
    return p;
  }
  const nouveau = () => { const f = new FakeSupabase({ users: USERS }); f.baState = [{ id: "main", version: 40, data: clone(B537.main), updated_at: new Date(NOW - H).toISOString() }, { id: "hist", version: 1, data: clone(B537.hist), updated_at: new Date(NOW - H).toISOString() }]; f.runV538Sql(); return f; };
  const attendre = async (p, f, ms = 12000, arg) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await p.evaluate(f, arg).catch(() => false)) return true; await sleep(200); } return false; };
  const fini = p => attendre(p, () => BA.Store.pendingCount() === 0 && BA.Store.status().sync === "ok");
  const vue = p => p.evaluate(VUE);
  const toucher = p => p.evaluate(() => BA.Actions.saveSettings({ thrHours: BA.Store.get().settings.thrHours }));   // une écriture sans effet visible
  const lignes = fake => (fake.baState || []).map(r => r.id).sort();
  const jours = fake => (fake.baState || []).filter(r => /^j\d{4}-\d{2}-\d{2}$/.test(r.id));
  const reqs = (fake, dev, re) => fake.requests.filter(q => q.device === dev && re.test(q.method + " " + decodeURIComponent(q.url)));

  if (run(1)) {
    console.log("\n== 1. Rangement, réunion, changements (dans la page, sans réseau)");
    const fake = nouveau(), ctx = await appareil(fake, "logique"), p = await ouvrir(ctx, "logique");
    const r = await p.evaluate(({ PURGEE }) => {
      const S = BA.Store, s0 = JSON.parse(JSON.stringify(S.get())), sp = S._split(JSON.parse(JSON.stringify(s0)));
      const back = S._assemble(sp.main, sp.hist, sp.arch, sp.parts);
      const ids = l => l.map(x => x.id);
      // réunions à trois (ce que j'avais lu, ma version, celle de la base)
      const E = (id, o) => Object.assign({ id, num: 3, code: "X", t: 1, resolved: true, resolvedAt: 1 }, o || {});
      const P = l => ({ sig: "?", evs: l });
      const base = P([E(1), E(2), E(3), E(4), E(5)]);
      const loc = P([E(1, { archived: true }), E(2), E(4), E(5), E(6)]);          // 1 changé ici, 3 supprimé ici, 6 ajouté ici
      const rem = P([E(1), E(2, { deleted: 99 }), E(3), E(5, { note: "là-bas" }), E(7)]);   // 2 et 5 changés là-bas, 4 supprimé là-bas, 7 ajouté là-bas
      const m3 = S._merge3("evts", base, loc, rem, 0).evs;
      const conflit = S._merge3("evts", P([E(8)]), P([E(8, { archived: true })]), P([E(8, { deleted: 5 })]), 0).evs;
      const j = (i, d) => ({ i, t: d, k: "sale", n: 3 });
      const mj = S._merge3("j2026-12-01", { e: [j(1, 10), j(2, 20)] }, { e: [j(1, 10), j(2, 20), j(3, 30)] }, { e: [j(2, 20), j(4, 40)] }, 0).e;
      const pp = S._pickPart("evts", P([E(1), E(2)]), "autre", P([E(2, { note: "moi" }), E(3)]), 0);
      return {
        nEvts: sp.parts.evts ? sp.parts.evts.evs.length : 0, evts: ids(sp.parts.evts ? sp.parts.evts.evs : []), mainEv: ids(sp.main.events),
        jold: sp.hist.jold.length, jours: Object.keys(sp.parts).filter(k => k[0] === "j").sort(), hp: sp.main.hp, sigs: Object.fromEntries(Object.entries(sp.parts).map(([k, v]) => [k, v.sig])),
        dansJours: Object.keys(sp.parts).filter(k => k[0] === "j").reduce((a, k) => a + sp.parts[k].e.length, 0),
        jourOk: Object.keys(sp.parts).filter(k => k[0] === "j").every(k => sp.parts[k].e.every(e => k === "j" + BA.Model.dayKey(e.t))),
        recents: sp.main.journal.length, sigAgain: S._split(JSON.parse(JSON.stringify(s0))).parts.evts.sig,
        backEv: S._stable(back.events) === S._stable(s0.events), backJ: S._stable(back.journal) === S._stable(s0.journal), backD: S._stable(back.daily) === S._stable(s0.daily), hasHp: "hp" in back,
        m3: m3.map(e => e.id + (e.archived ? "a" : "") + (e.deleted ? "d" : "") + (e.note ? "n" : "")).sort().join(","), conflit: conflit.map(e => e.archived ? "ici" : "là").join(""),
        mj: mj.map(e => e.i).join(","), pp: pp.evs.map(e => e.id + (e.note ? e.note : "")).join(","), purgee: s0.events.some(e => e.id === PURGEE)
      };
    }, { PURGEE });
    ok("à l'ouverture : l'alerte à la corbeille depuis plus de 30 jours est effacée pour de bon (comme avant)", !r.purgee);
    ok("alertes rangées (evts) : exactement les réglées / archivées / à la corbeille depuis plus de 2 jours (" + r.nEvts + ")", JSON.stringify(r.evts.slice().sort()) === JSON.stringify(ATT_EVTS.slice().sort()), { r: r.evts, attendu: ATT_EVTS });
    ok("dans le présent : les actives, celles réglées ou archivées depuis moins de 2 jours (" + r.mainEv.length + ")", r.mainEv.length === EVS_APRES.length - ATT_EVTS.length && r.mainEv.every(id => !ATT_EVTS.includes(id)));
    ok("journal : plus rien dans « hist » (jold vide) ; les vieux mouvements rangés par jour (heure belge), 100 récents dans le présent",
      r.jold === 0 && r.jourOk && r.dansJours === ATT_RANGES.length && r.recents === 100, { jold: r.jold, dansJours: r.dansJours, attendu: ATT_RANGES.length, recents: r.recents });
    const joursAtt = [...new Set(ATT_RANGES.map(e => "j" + jourBxl(e.t)))].sort();
    ok("62 jours de journal gardés : " + r.jours.length + " jours rangés (du " + r.jours[0] + " au " + r.jours[r.jours.length - 1] + "), les 100 plus récents restent dans le présent",
      JSON.stringify(r.jours) === JSON.stringify(joursAtt) && r.jours[0] >= "j" + jourBxl(J_MIN), { r: r.jours.slice(0, 3), att: joursAtt.slice(0, 3) });
    ok("main.hp : la signature de chaque partie rangée ; signature stable", JSON.stringify(r.hp) === JSON.stringify(r.sigs) && r.sigAgain === r.sigs.evts);
    ok("remis ensemble : mêmes alertes (même ordre, même contenu), même journal, mêmes ventes par jour, sans « hp »", r.backEv && r.backJ && r.backD && !r.hasHp, r);
    ok("réunion à trois : chaque côté garde ses ajouts, changements et suppressions", r.m3 === "1a,2d,5n,6,7", r.m3);
    ok("réunion à trois : un élément changé des deux côtés garde la version de cet appareil", r.conflit === "ici", r.conflit);
    ok("réunion à trois (journal) : ajouté ici (3) et là-bas (4) gardés, supprimé là-bas (1) supprimé", r.mj === "2,3,4", r.mj);
    ok("base qui ne correspond pas à « main » : réunion (la base gagne, rien ne se perd)", r.pp === "3,2,1", r.pp);
    // changements de « main » : 3000 modifications au hasard d'une vraie forme de « main »
    const f = await p.evaluate(() => {
      const S = BA.Store, sp = S._split(JSON.parse(JSON.stringify(S.get()))), a0 = JSON.parse(S._stable(sp.main));
      let graine = 12345; const hasard = n => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % n; };
      const muer = o => {
        const b = JSON.parse(JSON.stringify(o)), k = hasard(14);
        if (k === 0) b.seq += 1 + hasard(5);
        else if (k === 1) b.applied = (b.applied || []).concat(1e12 + hasard(1e6)).slice(-300);
        else if (k === 2 && b.journal.length) b.journal = b.journal.slice(hasard(3)).concat([{ t: Date.now(), k: "sale", n: 3, s: 11, q: 1, i: 9e10 + hasard(1e8) }]);
        else if (k === 3) b.events.unshift({ id: 8e10 + hasard(1e8), num: 7, code: "Y", t: 1, resolved: false, data: { a: hasard(9) } });
        else if (k === 4 && b.events.length) b.events[hasard(b.events.length)].resolved = true;
        else if (k === 5 && b.events.length) b.events.splice(hasard(b.events.length), 1);
        else if (k === 6) b.machines[hasard(b.machines.length)].sels[0].lots.push({ id: 5e9 + hasard(1e6), qty: hasard(6), date: Date.now() });
        else if (k === 7) { const m = b.machines[hasard(b.machines.length)]; if (m.sels[1] && m.sels[1].lots[0]) m.sels[1].lots[0].qty = hasard(6); }
        else if (k === 8) b.daily[Object.keys(b.daily)[0]] = { 3: { s: hasard(20) } };
        else if (k === 9) delete b.settings.thrHours;
        else if (k === 10) b.settings.nouveau = { x: [1, 2, hasard(9)] };
        else if (k === 11) b.machines.reverse();
        else if (k === 12) b.events = b.events.slice().reverse();
        else b.hp = Object.assign({}, b.hp, { ["j2026-12-0" + hasard(9)]: "j" + hasard(99) });
        return b;
      };
      let a = a0, bons = 0, taille = 0, entier = 0;
      for (let n = 0; n < 3000; n++) {
        const b = muer(a), d = S._diffVal(a, b, 0) || {}, c = S._appliquer(a, d);
        if (S._stable(c) === S._stable(b) && S._empreinte(S._stable(c)) === S._empreinte(S._stable(b))) bons++;
        taille += JSON.stringify(d).length; entier += S._stable(b).length; a = b;
      }
      const tamper = S._empreinte(S._stable(a0)) === S._empreinte(S._stable(Object.assign({}, a0, { seq: a0.seq + 1 })));
      return { bons, moy: Math.round(taille / 3000), entier: Math.round(entier / 3000), tamper };
    });
    ok("changements de « main » : 3 000 modifications au hasard, le résultat est EXACTEMENT la nouvelle version à chaque fois", f.bons === 3000, f);
    ok("taille moyenne d'un changement : " + f.moy + " octets, contre " + f.entier + " pour tout « main » (" + Math.round(f.entier / Math.max(1, f.moy)) + " fois moins)", f.moy * 10 < f.entier, f);
    ok("empreinte : un seul chiffre changé donne une autre empreinte", !f.tamper);
    await ctx.close();
  }

  // ---------- 2 à 8 : un seul faux Supabase (comme la vraie base), deux appareils ----------
  const fake = nouveau();
  let pc, tel, ctxPc, ctxTel, vuePc;
  if (run(2) || run(3) || run(4) || run(5) || run(6) || run(7) || run(8)) {
    console.log("\n== 2. Mise à jour : premier envoi de la v5.38 sur des données de la v5.37");
    ctxPc = await appareil(fake, "pc"); pc = await ouvrir(ctxPc, "pc");
    await fini(pc);
    vuePc = await vue(pc);
    const att = clone(EVS_APRES);
    ok("en mémoire : toutes les alertes (" + vuePc.nEv + "), le journal de 62 jours (" + vuePc.nJ + " mouvements)", vuePc.nEv === att.length && vuePc.nJ === ATT_JOUR.length, vuePc);
    const evts = fake.ba("evts"), main = fake.ba("main"), hist = fake.ba("hist");
    ok("ligne « evts » écrite avec les " + ATT_EVTS.length + " vieilles alertes", evts && JSON.stringify(evts.data.evs.map(e => e.id).sort()) === JSON.stringify(ATT_EVTS.slice().sort()), evts && evts.data.evs.length);
    ok("« hist » ne garde plus les vieux mouvements (jold vide), mais toujours les ventes par jour", hist && hist.data.jold.length === 0 && Object.keys(hist.data.days).length >= 60, hist && { jold: hist.data.jold.length, days: Object.keys(hist.data.days).length });
    const js = jours(fake), nRanges = js.reduce((a, r) => a + r.data.e.length, 0);
    ok("journal rangé par jour : " + js.length + " lignes, " + nRanges + " mouvements (tous les vieux mouvements de moins de 62 jours)", nRanges === ATT_RANGES.length && js.every(r => r.data.e.every(e => r.id === "j" + jourBxl(e.t))), { nRanges, attendu: ATT_RANGES.length });
    ok("« main » cite chaque partie rangée avec sa signature (hp)", main.data.hp && Object.keys(main.data.hp).length === js.length + 1 && main.data.hp.evts === evts.data.sig && js.every(r => main.data.hp[r.id] === r.data.sig));
    const t537 = JSON.stringify(B537.main).length, t538 = JSON.stringify(main.data).length;
    ok("« main » plus léger : " + Math.round(t537 / 1024) + " Ko → " + Math.round(t538 / 1024) + " Ko", t538 < t537 * 0.7, { t537, t538 });
    const s = await pc.evaluate(() => ({ d: BA.Store.get().daily }));
    ok("ventes par jour : identiques, jour par jour (" + Object.keys(DAILY).length + " jours, 2 machines)", JSON.stringify(Object.keys(s.d).sort().map(k => [k, s.d[k]])) === JSON.stringify(Object.keys(DAILY).sort().map(k => [k, DAILY[k]])));
    const v1 = fake.ba("main").version;
    await toucher(pc); await fini(pc);
    ok("écriture suivante : aucune partie rangée réécrite (rien n'y a changé)", fake.ba("main").version === v1 + 1 && fake.ba("evts").version === evts.version && jours(fake).every(r => r.version === 1));
    ok("chaque écriture de « main » laisse ses changements (ba_main_diffs)", fake.t.ba_main_diffs.some(d => d.v === v1 + 1 && d.de === v1));
  }

  if (run(3) || run(4) || run(5) || run(6) || run(7) || run(8)) {
    console.log("\n== 3. Appareil neuf (téléphone) : il relit tout et voit exactement la même chose");
    ctxTel = await appareil(fake, "tel", { tel: true }); tel = await ouvrir(ctxTel, "tel");
    await fini(tel);
    const vt = await vue(tel), vp = await vue(pc);
    ok("mêmes alertes (même ordre), même journal, mêmes ventes par jour, même stock que le PC", vt.ev === vp.ev && vt.ordreEv === vp.ordreEv && vt.j === vp.j && vt.d === vp.d && vt.m === vp.m, { vt, vp });
    // écrans : admin et opérateur, sur un appareil neuf, affichent EXACTEMENT le même texte sur les données rangées que sur
    // les mêmes données au format d'avant (v5.37)
    const PAGES = { "index.html": ["dashboard", "alerts", "history", "details:3", "details:7", "stats", "products"], "operateur.html": ["dashboard", "todo", "history", "details:3", "details:7", "more"] };
    const texte = async (p, v) => {
      const [id, num] = v.split(":");
      await p.evaluate(([id, num]) => { if (num) BA.Shell.state.machine = Number(num); BA.Shell.go(id); }, [id, num]); await sleep(500);
      await p.evaluate(() => document.querySelectorAll("#app-main details:not([open])").forEach(d => d.open = true)); await sleep(250);
      return p.evaluate(() => document.getElementById("app-main").innerText.replace(/[ \t]+/g, " "));
    };
    for (const page of Object.keys(PAGES)) {
      const fAvant = nouveau(), cA = await appareil(fAvant, "avant-" + page, { tel: page !== "index.html" }), pA = await ouvrir(cA, "avant-" + page, page);
      const cB = await appareil(fake, "apres-" + page, { tel: page !== "index.html" }), pB = await ouvrir(cB, "apres-" + page, page);
      const diff = [];
      for (const v of PAGES[page]) {
        const a = await texte(pA, v), b = await texte(pB, v);
        if (a !== b || a.length < 40) { const la = a.split("\n"), lb = b.split("\n"); const i = la.findIndex((x, k) => x !== lb[k]); diff.push(v + " : « " + (la[i] || "").slice(0, 80) + " » / « " + (lb[i] || "").slice(0, 80) + " »"); }
        if (v === "alerts" || v === "history") await pB.screenshot({ path: path.join(OUT, (page === "index.html" ? "admin-" : "op-") + v + ".png") });
      }
      ok((page === "index.html" ? "admin" : "opérateur") + " : " + PAGES[page].length + " pages identiques au caractère près avant et après le rangement", diff.length === 0, diff);
      await cA.close(); await cB.close();
    }
  }

  if (run(4) || run(5) || run(6) || run(7) || run(8)) {
    console.log("\n== 4. Seuls les changements de « main » sont téléchargés");
    await tel.evaluate(() => BA.Store.pull()); await sleep(400);              // à jour avant de compter
    const st0 = await tel.evaluate(() => BA.Store.diffStats());
    const n0 = reqs(fake, "tel", /GET \/rest\/v1\/ba_state\?select=id,version,data&id=eq\.main/).length;
    if (process.env.DIAG) console.log("   diag avant :", JSON.stringify({ tel: await tel.evaluate(() => BA.Store.status().version), main: fake.ba("main").version, diffs: fake.t.ba_main_diffs.map(d => d.v + "<" + d.de).join(" ") }));
    for (let k = 0; k < 4; k++) {
      await pc.evaluate(k => { const s = BA.Store.get(); BA.Actions.archiveEvent(s.events.find(e => !e.archived && !e.resolved).id, true); }, k);
      await fini(pc);
      await tel.evaluate(() => BA.Store.pull()); await sleep(400);
      if (process.env.DIAG) console.log("   diag " + k + " :", JSON.stringify({ tel: await tel.evaluate(() => [BA.Store.status().version, BA.Store.diffStats()]), main: fake.ba("main").version, diffs: fake.t.ba_main_diffs.slice(-3).map(d => d.v + "<" + d.de).join(" ") }));
    }
    const st1 = await tel.evaluate(() => BA.Store.diffStats());
    const n1 = reqs(fake, "tel", /GET \/rest\/v1\/ba_state\?select=id,version,data&id=eq\.main/).length;
    ok("4 changements faits sur le PC : le téléphone n'a téléchargé que les changements (4 fois), jamais tout « main »", st1.lus - st0.lus === 4 && st1.complets === st0.complets && n1 === n0, { st0, st1, n0, n1 });
    let vt = await vue(tel), vp = await vue(pc);
    ok("et il voit exactement la même chose que le PC", vt.ev === vp.ev && vt.ordreEv === vp.ordreEv && vt.j === vp.j && vt.d === vp.d && vt.m === vp.m, { vt, vp });
    // dans l'autre sens : un retrait sur le téléphone
    await tel.evaluate(() => { const s = BA.Store.get(); BA.Actions.deleteEvents([s.events.find(e => e.resolved && !e.deleted).id]); });
    await fini(tel);
    const sp0 = await pc.evaluate(() => BA.Store.diffStats());
    await pc.evaluate(() => BA.Store.pull()); await sleep(400);
    const sp1 = await pc.evaluate(() => BA.Store.diffStats());
    vt = await vue(tel); vp = await vue(pc);
    ok("changement fait sur le téléphone : le PC ne lit que le changement, et voit la même chose", sp1.lus === sp0.lus + 1 && vt.ev === vp.ev && vt.j === vp.j, { sp0, sp1 });
    const tailles = fake.t.ba_main_diffs.slice(-5).map(d => JSON.stringify(d.d).length), tm = JSON.stringify(fake.ba("main").data).length;
    ok("taille des derniers changements : " + tailles.join(", ") + " octets (tout « main » : " + tm + ")", tailles.every(x => x < tm / 5), { tailles, tm });
    // redémarrage : copie exacte de la dernière visite + changements depuis
    await pc.evaluate(() => { const s = BA.Store.get(); BA.Actions.archiveEvent(s.events.find(e => !e.archived && !e.resolved).id, true); });
    await fini(pc);
    const nMain0 = reqs(fake, "tel", /GET \/rest\/v1\/ba_state\?select=id,version,data&id=in\.\(main,hist,arch\)/).length;
    await ouvrir(ctxTel, "tel", "index.html", { page: tel });
    await fini(tel);
    const sr = await tel.evaluate(() => BA.Store.diffStats());
    const nMain1 = reqs(fake, "tel", /GET \/rest\/v1\/ba_state\?select=id,version,data&id=in\.\(main,hist,arch\)/).length;
    vt = await vue(tel); vp = await vue(pc);
    ok("téléphone rouvert : « main » n'est pas retéléchargé (copie de la dernière visite + 1 changement)", sr.demarrage === "changements" && nMain1 === nMain0, { sr, nMain0, nMain1 });
    ok("parties rangées pas retéléchargées non plus (copies de l'appareil, même signature)", reqs(fake, "tel", /GET \/rest\/v1\/ba_state\?select=id,version,data&id=in\.\(evts/).length <= 1);
    ok("rouvert : il voit exactement la même chose que le PC", vt.ev === vp.ev && vt.ordreEv === vp.ordreEv && vt.j === vp.j && vt.d === vp.d && vt.m === vp.m, { vt, vp });
  }

  if (run(5) || run(6) || run(7) || run(8)) {
    console.log("\n== 5. Garde-fous : changement abîmé, version sans changements, table absente");
    // changement abîmé dans la base (empreinte fausse) : relecture complète, rien de faux
    await pc.evaluate(() => { const s = BA.Store.get(); BA.Actions.archiveEvent(s.events.find(e => !e.archived && !e.resolved).id, true); });
    await fini(pc);
    const dl = fake.t.ba_main_diffs[fake.t.ba_main_diffs.length - 1];
    dl.d = { o: { seq: { "=": 1 } } };                                             // contenu faux
    const a0 = await tel.evaluate(() => BA.Store.diffStats());
    await tel.evaluate(() => BA.Store.pull()); await sleep(500);
    const a1 = await tel.evaluate(() => BA.Store.diffStats());
    let vt = await vue(tel), vp = await vue(pc);
    ok("changement abîmé : empreinte différente → tout « main » relu, et le téléphone voit juste", a1.refus === a0.refus + 1 && a1.complets === a0.complets + 1 && vt.ev === vp.ev && vt.seq === vp.seq, { a0, a1 });
    // un appareil resté en v5.37 écrit « main » (pas de changements écrits) : relecture complète
    const m = fake.ba("main"); m.data = clone(m.data); m.data.settings.thrHours = 36; m.version++;
    const b0 = await tel.evaluate(() => BA.Store.diffStats());
    await tel.evaluate(() => BA.Store.pull()); await sleep(500);
    const b1 = await tel.evaluate(() => ({ st: BA.Store.diffStats(), thr: BA.Store.get().settings.thrHours }));
    ok("écriture d'une ancienne version (sans changements) : tout « main » relu, rien de perdu", b1.st.complets === b0.complets + 1 && b1.thr === 36, { b0, b1 });
    await pc.evaluate(() => BA.Store.pull()); await sleep(300);
    // table absente (commandes SQL v5.38 pas faites) : tout marche comme avant
    const f2 = nouveau(); delete f2.t.ba_main_diffs;
    const c3 = await appareil(f2, "sansTable"), p3 = await ouvrir(c3, "sansTable");
    await toucher(p3); await fini(p3);
    const s3 = await p3.evaluate(() => BA.Store.diffStats());
    ok("sans la table ba_main_diffs : l'appli marche comme avant (écritures OK, relecture complète)", s3.off === true && f2.ba("main").version > 40 && f2.ba("evts"), s3);
    await c3.close();
  }

  if (run(6) || run(7) || run(8)) {
    console.log("\n== 6. Deux appareils hors ligne changent les alertes RANGÉES, puis le réseau revient en même temps");
    const ev = await pc.evaluate(() => BA.Store.get().events.filter(e => e.resolved && !e.deleted && !e.archived).map(e => e.id));
    const vieilles = ev.filter(id => ATT_EVTS.includes(id));
    const trash = await pc.evaluate(() => BA.Store.get().events.filter(e => e.deleted).map(e => e.id));
    fake.setOffline("pc", true); fake.setOffline("tel", true);
    await pc.evaluate(id => BA.Actions.deleteEvents([id]), vieilles[0]);              // PC : met une vieille alerte à la corbeille
    await tel.evaluate(id => BA.Actions.archiveEvent(id, true), vieilles[1]);         // téléphone : archive une autre vieille alerte
    await tel.evaluate(id => BA.Actions.purgeEvents([id]), trash[0]);                 // téléphone : efface pour de bon une alerte de la corbeille
    await sleep(800);
    fake.setOffline("pc", false); fake.setOffline("tel", false);
    await Promise.all([pc.evaluate(() => BA.Store.flush()), tel.evaluate(() => BA.Store.flush())]);
    await fini(pc); await fini(tel);
    await pc.evaluate(() => BA.Store.pull()); await tel.evaluate(() => BA.Store.pull()); await sleep(600);
    const r = await pc.evaluate(({ a, b, c }) => { const s = BA.Store.get(), f = id => s.events.find(e => e.id === id); return { a: f(a) && !!f(a).deleted, b: f(b) && f(b).archived, c: !f(c) }; }, { a: vieilles[0], b: vieilles[1], c: trash[0] });
    const vt = await vue(tel), vp = await vue(pc);
    const base = fake.ba("evts").data.evs, fb = id => base.find(e => e.id === id);
    ok("les trois changements sont gardés (corbeille, archivage, effacement définitif)", r.a && r.b && r.c, r);
    ok("dans la base aussi (ligne « evts »)", fb(vieilles[0]) && fb(vieilles[0]).deleted && fb(vieilles[1]) && fb(vieilles[1]).archived && !fb(trash[0]));
    ok("les deux appareils voient exactement la même chose", vt.ev === vp.ev && vt.ordreEv === vp.ordreEv && vt.j === vp.j, { vt, vp });
  }

  if (run(7) || run(8)) {
    console.log("\n== 7. Démarrage SANS réseau, changement hors ligne, puis retour du réseau");
    const avant = await vue(tel);
    await tel.close();
    fake.setOffline("tel", true);
    tel = await ctxTel.newPage(); tel.on("pageerror", e => errs.push("tel : " + e.message));
    if (process.env.DIAG) tel.on("console", m => console.log("   [tel] " + m.text().slice(0, 200)));
    await tel.goto(URL0 + "index.html"); await tel.waitForSelector("#app-nav button", { timeout: 45000, state: "attached" }); await sleep(1500);
    const hors = await vue(tel);
    ok("sans réseau : l'appli le sait (« hors ligne ») et attendra la base pour écrire les parties rangées", await tel.evaluate(() => BA.Store.status().sync === "offline" && BA.Store._parts().missing === true));
    ok("sans réseau : l'appli démarre avec toutes ses alertes et tout son journal (copies de l'appareil)", hors.ev === avant.ev && hors.j === avant.j && hors.d === avant.d, { avant, hors });
    const vid = await tel.evaluate(() => BA.Store.get().events.find(e => e.deleted).id);
    await tel.evaluate(id => BA.Actions.restoreEvents([id]), vid);                    // remet une alerte rangée de la corbeille
    await pc.evaluate(() => BA.Actions.saveSettings({ tempMax: 19 }));             // et le PC écrit entre-temps
    await fini(pc);
    fake.setOffline("tel", false);
    await tel.evaluate(() => window.dispatchEvent(new Event("online")));
    await tel.evaluate(() => BA.Store.flush()); await fini(tel);
    await pc.evaluate(() => BA.Store.pull()); await sleep(500);
    const vt = await vue(tel), vp = await vue(pc);
    const r = await pc.evaluate(id => { const s = BA.Store.get(), e = s.events.find(x => x.id === id); return e && !e.deleted && !e.archived && s.settings.tempMax === 19; }, vid);
    const r2 = await tel.evaluate(() => BA.Store.get().settings.tempMax === 19);
    ok("retour du réseau : le changement fait hors ligne est gardé, celui du PC aussi", r && r2 && vt.ev === vp.ev && vt.ordreEv === vp.ordreEv, { r, r2, vt, vp });
    ok("rien de perdu : même journal et mêmes ventes par jour partout", vt.j === vp.j && vt.d === vp.d && vp.nJ === ATT_JOUR.length);
  }

  if (run(8)) {
    console.log("\n== 8. Journal : 62 jours, mouvements rangés en série, ancienne version qui range encore dans « hist »");
    // 350 ventes de plus : les plus vieilles passent du présent aux jours rangés (une seule fois, sans rien perdre)
    await pc.evaluate(() => BA.Store.update(s => { for (let k = 0; k < 350; k++) BA.Model.log(s, { k: "sale", n: 3, s: 11, y: "gris", q: 1 }); }));
    await fini(pc);
    const nJ = await pc.evaluate(() => BA.Store.get().journal.length);
    ok("350 mouvements ajoutés : tous dans la mémoire (" + nJ + ")", nJ === ATT_JOUR.length + 350, nJ);
    const recents = fake.ba("main").data.journal.length, ranges = jours(fake).reduce((a, r) => a + r.data.e.length, 0);
    ok("le présent garde au plus 300 mouvements (" + recents + "), le reste est rangé (" + ranges + ")", recents <= 300 && recents + ranges === nJ, { recents, ranges, nJ });
    await tel.evaluate(() => BA.Store.pull()); await sleep(600);
    let vt = await vue(tel), vp = await vue(pc);
    ok("le téléphone voit le même journal", vt.j === vp.j && vt.nJ === vp.nJ, { vt, vp });
    // ancienne version (v5.37) qui range encore des mouvements dans « hist » (jold) : repris par la v5.38, rien de perdu
    const h = fake.ba("hist"); h.data = clone(h.data); h.data.jold = [{ t: NOW - 3 * DAY, b: "op", k: "rm", n: 7, s: 12, q: 1, i: 6999990 }]; h.data.sig = "v537|autre";
    const m = fake.ba("main"); m.data = clone(m.data); m.data.h = "v537|autre"; m.version++;
    await pc.evaluate(() => BA.Store.pull()); await sleep(500);
    const repris = await pc.evaluate(() => BA.Store.get().journal.some(e => e.i === 6999990));
    await toucher(pc); await fini(pc);
    const range = jours(fake).some(r => r.data.e.some(e => e.i === 6999990)) && fake.ba("hist").data.jold.length === 0;
    ok("mouvement rangé dans « hist » par une ancienne version : repris en mémoire, puis rangé dans son jour", repris && range, { repris, range });
    // 3 jours plus tard : les jours de plus de 62 jours sortent de « main » et de la mémoire (comme avant)
    const plus3 = NOW + 3 * DAY;
    await ctxPc.clock.setFixedTime(plus3);
    await toucher(pc); await fini(pc);
    const hp = Object.keys(fake.ba("main").data.hp).filter(k => k[0] === "j").sort();
    const nj = await pc.evaluate(() => BA.Store.get().journal.length);
    ok("3 jours plus tard : le plus vieux jour cité est d'il y a 62 jours au plus (" + hp[0] + ")", hp[0] >= "j" + jourBxl(plus3 - 62 * DAY), hp.slice(0, 2));
    ok("mémoire : les mouvements de plus de 62 jours sont retirés (comme avant), les autres restent", nj === ATT_JOUR.filter(e => e.t >= plus3 - 62 * DAY).length + 350 + 1, nj);
    await ctxPc.clock.setFixedTime(NOW);
  }
  if (ctxPc) await ctxPc.close();
  if (ctxTel) await ctxTel.close();

  if (run(9)) {
    console.log("\n== 9. Relevés des boîtiers : une seule requête pour toutes les machines");
    const f = new FakeSupabase({ users: USERS, boitiers: true });
    const s = etat(); s.events = []; s.journal = []; s.daily = {};
    s.machines.push({ id: "FAS-538000009", num: 9, name: "Parc", street: "Rue 9", city: "Gent", region: "vl", serial: "", door: false, link: false, power: false, temp: null, sels: [] });
    s.machines.forEach(m => { m.sels = [11, 12, 13].map(n => ({ n, cap: 6, type: n === 13 ? "blanc" : "gris", price: 3, lots: [{ id: 100 + m.num * 10 + n, qty: 6, date: NOW - 6 * H }] })); });
    f.baState = [{ id: "main", version: 3, data: s, updated_at: new Date(NOW - H).toISOString() }]; f.runV538Sql();
    const devs = s.machines.map((m, k) => ({ id: "d000000" + k + "-0000-0000-0000-00000000000a", name: "Boîtier " + m.num, machine_id: m.id, key_hash: String(k).repeat(64), last_seen: new Date(NOW - 2 * MIN).toISOString(), created_at: "2026-10-27T10:0" + k + ":00Z", info: { fw: "1.7.0", mode: 0, stok: true, hb: 30 } }));
    f.t.devices.push(...devs);
    let rid = 0;
    const ajout = (k, ventes, at) => f.t.device_reports.push({ id: ++rid, device_id: devs[k].id, machine_id: devs[k].machine_id, raw: rel("FAS000000001", ventes), role: "boitier", received_at: new Date(at).toISOString() });
    // relevés de départ, puis des ventes, mélangés entre les 3 machines
    [0, 1, 2].forEach(k => ajout(k, { 11: 100, 12: 50, 13: 10 }, NOW - 50 * MIN));
    ajout(0, { 11: 101, 12: 50, 13: 10 }, NOW - 40 * MIN); ajout(2, { 11: 100, 12: 51, 13: 10 }, NOW - 39 * MIN); ajout(1, { 11: 102, 12: 50, 13: 10 }, NOW - 38 * MIN);
    ajout(0, { 11: 102, 12: 51, 13: 10 }, NOW - 30 * MIN);
    const c = await appareil(f, "releves"), p = await ouvrir(c, "releves");
    await attendre(p, () => BA.Store.get().machines.every(m => m.g4 && m.g4.rid >= 4), 20000);
    await p.evaluate(() => BA.Boitiers.refresh(true)); await sleep(800);
    const ventes = await p.evaluate(() => { const s = BA.Store.get(), j = Object.values(s.daily).pop() || {}; return Object.fromEntries(s.machines.map(m => [m.num, ((j[m.num] || {}).s) || 0])); });
    ok("ventes comptées pour chaque machine, chacune depuis SON dernier relevé (3, 2 et 1 ventes)", ventes[3] === 3 && ventes[7] === 2 && ventes[9] === 1, ventes);
    const n0 = reqs(f, "releves", /GET \/rest\/v1\/device_reports/).length;
    await p.evaluate(() => BA.Boitiers.refresh(true)); await sleep(500);
    const n1 = reqs(f, "releves", /GET \/rest\/v1\/device_reports/).length;
    ok("un tour sans relevé nouveau : 1 seule requête pour les 3 machines (avant : 3)", n1 - n0 === 1, { n0, n1 });
    const u = decodeURIComponent(reqs(f, "releves", /GET \/rest\/v1\/device_reports/).pop().url);
    ok("la requête demande à chaque machine seulement ce qui suit SON dernier relevé traité (7, 6 et 5)", /or=\(and\(machine_id\.eq\."FAS-538000003",id\.gt\.7\),and\(machine_id\.eq\."FAS-538000007",id\.gt\.6\),and\(machine_id\.eq\."FAS-538000009",id\.gt\.5\)\)/.test(u), u);
    // 60 relevés d'un coup (paquets de 25)
    for (let k = 0; k < 60; k++) ajout(k % 3, { 11: 110 + k, 12: 60, 13: 10 }, NOW - 20 * MIN + k * 1000);
    const n2 = reqs(f, "releves", /GET \/rest\/v1\/device_reports/).length;
    await p.evaluate(() => BA.Boitiers.refresh(true)); await attendre(p, () => BA.Store.get().machines.every(m => m.g4 && m.g4.rid >= 65), 20000);
    const rids = await p.evaluate(() => BA.Store.get().machines.map(m => m.g4.rid));
    const n3 = reqs(f, "releves", /GET \/rest\/v1\/device_reports/).length;
    const v60 = await p.evaluate(() => { const s = BA.Store.get(), j = Object.values(s.daily).pop() || {}; return Object.fromEntries(s.machines.map(m => [m.num, ((j[m.num] || {}).s) || 0])); });
    ok("60 relevés d'un coup : tous traités, dans l'ordre (dernier traité de chaque machine : " + rids.join(", ") + "), en " + (n3 - n2) + " requêtes de 25", rids.join(",") === "65,66,67" && n3 - n2 === 3, { rids, n: n3 - n2 });
    // attendu : pour chaque machine, compteurs du dernier relevé − compteurs du relevé de départ (tout compté, rien en double)
    const tot = v => Object.values(v).reduce((a, x) => a + x, 0), att = {};
    [3, 7, 9].forEach((num, k) => { const l = f.t.device_reports.filter(r => r.machine_id === devs[k].machine_id); const c0 = P.toAudit(P.parse(l[0].raw)), c1 = P.toAudit(P.parse(l[l.length - 1].raw)); att[num] = c1.total_count - c0.total_count; });
    ok("et les ventes de tous ces relevés sont comptées, sans double (" + JSON.stringify(v60) + ")", JSON.stringify(v60) === JSON.stringify(att), { v60, att });
    await c.close();
  }

  if (run(10)) {
    console.log("\n== 10. Appli cachée (autre onglet, téléphone en veille) : rien n'est téléchargé");
    const f = new FakeSupabase({ users: USERS, boitiers: true });
    const s = etat(); s.events = []; s.journal = [];
    f.baState = [{ id: "main", version: 3, data: s, updated_at: new Date(NOW - H).toISOString() }]; f.runV538Sql();
    f.t.devices.push({ id: "d0000000-0000-0000-0000-00000000000b", name: "Boîtier 3", machine_id: "FAS-538000003", key_hash: "b".repeat(64), last_seen: new Date(NOW - 2 * MIN).toISOString(), created_at: "2026-10-27T10:00:00Z", info: { fw: "1.7.0" } });
    const c = await appareil(f, "cache"), p = await ouvrir(c, "cache");
    await sleep(3500);
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
    const n0 = f.requests.filter(q => q.device === "cache").length;
    // un autre appareil écrit pendant ce temps (l'appli cachée ne relit rien)
    const m = f.ba("main"); m.data = clone(m.data); m.data.settings.thrHours = 30; m.version++; f.broadcast("ba_state", "UPDATE", m, { id: "main" });
    console.log("   (attente de 65 s : une minute entière, appli cachée)");
    await sleep(65000);
    const pendant = f.requests.filter(q => q.device === "cache").slice(n0);
    ok("caché pendant plus d'une minute : aucune requête (ni « main », ni boîtiers, ni relevés)", pendant.filter(q => /ba_state|devices|device_reports|ba_demandes/.test(q.url)).length === 0, pendant.map(q => q.method + " " + q.url.slice(0, 80)));
    await c.clock.setFixedTime(NOW + 2 * MIN);                                    // (l'heure de la page est figée pour l'essai : on l'avance d'1 min 5 s)
    await p.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); document.dispatchEvent(new Event("visibilitychange")); });
    const vu = await attendre(p, () => BA.Store.get().settings.thrHours === 30, 8000);
    const apres = f.requests.filter(q => q.device === "cache").slice(n0);
    ok("revenu à l'écran : la base est relue tout de suite (changement de l'autre appareil visible), boîtiers revérifiés", vu && apres.some(q => /devices/.test(q.url)), apres.map(q => q.url.slice(0, 60)));
    await c.close();
  }

  ok("aucune erreur JavaScript dans les pages", errs.length === 0, errs.slice(0, 5));
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST OK");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
