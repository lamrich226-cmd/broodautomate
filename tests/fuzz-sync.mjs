// Essai AU HASARD de la synchronisation entre appareils (v5.39.7) : 3 appareils (vraie appli dans Chromium, faux Supabase, données
// inventées) font des milliers d'opérations tirées au sort : ventes (du jour ou en retard de 2 à 6 jours), retraits, réglages,
// alertes ; et pendant ce temps : le temps avance (changements de jour), des appareils s'endorment et se réveillent (et écrivent
// avant de relire), le réseau coupe, une réponse se perd (écrit mais pas confirmé), une page est rechargée, une correction est faite
// directement dans la base. À la fin, tout le monde se réveille et se synchronise, puis on vérifie :
//   A. base : ventes et retraits de CHAQUE jour = ce qui a été fait (rien de perdu, rien en double) ;
//   B. chaque appareil a exactement les mêmes chiffres que la base ;
//   C. chaque réglage fait une seule fois (ni perdu, ni refait) ; D. chaque vente une seule fois dans le journal, chaque alerte une fois ;
//   E. signatures cohérentes (main.h = hist.sig, main.hp = signature de chaque jour du journal) ; F. aucune erreur JavaScript.
// node fuzz-sync.mjs <dossier du site> [scénarios=3] [graine=1] [étapes=40]
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || "..");
const NSC = Number(process.argv[3] || 3), SEED0 = Number(process.argv[4] || 1), STEPS = Number(process.argv[5] || 40), STRESS = process.env.STRESS === "1";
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
const clone = o => JSON.parse(JSON.stringify(o));
const iso = t => new Date(t).toISOString();
const H = 3600000, DAY = 86400000, MIN = 60000;
const USERS = [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" }];
const jourBxl = t => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
const TMAX = new Date("2026-12-14T20:00:00+01:00").getTime();       // avant l'heure réelle : jetons du faux Supabase valables
function hasard(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- données de départ (format v5.37 : l'appli les range au premier envoi) ----------
function base(T0) {
  const out = []; let i = 7000000;
  for (let d = 30; d >= 0; d--) for (let k = 0; k < 6; k++) { const t = T0 - d * DAY - (11 - k) * H; if (t <= T0) out.push({ t, b: "op", k: k % 2 ? "sale" : "load", n: 4, s: 11, y: "gris", q: 1, i: i++ }); }
  const daily = {};
  for (let k = 30; k >= 0; k--) daily[jourBxl(T0 - k * DAY)] = { 4: { s: 20 + (k % 5), r: 60, l: 25, x: 2 + (k % 3), c: 30 } };
  const mk = (n, lots) => ({ n, cap: 6, type: "gris", price: 3, lots });
  const s = { v: 1, hv: 2, seq: 99000000, histRev: 5, real: { v: 5, created: T0 - 120 * DAY }, epoch: "fuzz", thr48: true, orders: [], applied: [], missions: [], moves: [],
    machines: [{ id: "FAS-FUZZ00004", num: 4, name: "Melrose", street: "Rue", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: null,
      sels: [mk(11, [{ id: 1, qty: 3, date: T0 - 5 * H }]), mk(12, [{ id: 2, qty: 3, date: T0 - 5 * H }])] }],
    events: [], journal: out, interventions: [], daily,
    settings: { dayHour: 4, tempMax: 18, tempMin: 14, emptyPct: 0, thrHours: 400, salePrice: 3, fixedMonthly: 150, ecouteMin: 60, purchase: {} },
    customTypes: [], dayDecisions: {}, profileManual: {}, calendar: [] };
  const cut = jourBxl(T0 - 2 * DAY), jcut = s.journal[s.journal.length - 61].i;
  const main = Object.assign({}, s, { daily: {}, journal: s.journal.filter(e => e.i > jcut), jcut, h: "v537|fuzz" });
  const days = {};
  Object.keys(s.daily).forEach(k => { if (k < cut) days[k] = s.daily[k]; else main.daily[k] = s.daily[k]; });
  return { main, hist: { sig: "v537|fuzz", days, jold: s.journal.filter(e => e.i <= jcut) } };
}
const estJour = id => /^j\d{4}-\d{2}-\d{2}$/.test(id);
const dbDaily = f => Object.assign({}, clone(f.ba("hist").data.days || {}), clone(f.ba("main").data.daily || {}));
const coherent = f => { const m = f.ba("main").data, h = f.ba("hist").data, js = f.baState.filter(r => estJour(r.id));
  return m.h === h.sig && js.every(r => m.hp && m.hp[r.id] === r.data.sig); };
// correction faite directement dans la base (comme le SQL du 16/12) sur un vieux jour qu'aucune opération ne touche
function corriger(f, jour, v) {
  const h = f.ba("hist"), m = f.ba("main");
  if (!h || !m || m.data.h !== h.data.sig || !h.data.days[jour] || !h.data.days[jour][4]) return false;
  const rev = m.data.histRev || 0, nrev = rev + 1, fin = new RegExp("\\|" + rev + "$");
  h.data = clone(h.data); h.data.days[jour][4].x = v;
  const p = h.data.sig.split("|"); p[3] = String(nrev); h.data.sig = p.join("|"); h.version++;
  f.baState.filter(r => estJour(r.id)).forEach(r => { r.data = clone(r.data); r.data.sig = r.data.sig.replace(fin, "|" + nrev); r.version++; });
  m.data = clone(m.data);
  Object.keys(m.data.hp || {}).forEach(k => { if (estJour(k)) m.data.hp[k] = m.data.hp[k].replace(fin, "|" + nrev); });
  m.data.histRev = nrev; m.data.h = h.data.sig; m.version++;
  f.broadcast("ba_state", "UPDATE", m, { id: "main" });
  return true;
}

(async () => {
  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch();
  let total = { sc: 0, ok: 0, ops: 0, etapes: 0, verifs: 0 }; const echecs = [];

  for (let sc = 0; sc < NSC; sc++) {
    const seed = SEED0 + sc, R = hasard(seed * 7919 + 13), pick = l => l[Math.floor(R() * l.length)];
    const T0 = new Date("2026-11-25T09:00:00+01:00").getTime() + Math.floor(R() * 10) * H;
    let T = T0;
    const f = new FakeSupabase({ users: USERS }); const b = base(T0);
    f.baState = [{ id: "main", version: 40, data: b.main, updated_at: iso(T0 - H) }, { id: "hist", version: 1, data: b.hist, updated_at: iso(T0 - H) }]; f.runV538Sql();
    const errs = [], log = [];
    const L = m => { log.push("[" + log.length + "] " + jourBxl(T) + " " + new Date(T).toISOString().slice(11, 16) + " " + m); };
    const exp = { s: {}, x: {} }, fz = new Set(), ventes = new Set(), alertes = new Set();
    const D = [];
    async function ouvrir(d) {
      const p = await d.ctx.newPage();
      p.on("pageerror", e => errs.push(d.nom + " : " + e.message));
      p.on("console", m => { if (m.type() === "error" && !/WebSocket|Failed to load resource|internetdisconnected|connectionreset|Envoi impossible|Lecture de la base/i.test(m.text())) errs.push(d.nom + " : " + m.text()); });
      await p.goto(URL0 + "index.html");
      const champ = await p.waitForSelector("#login-email, #app-nav button", { timeout: 30000, state: "attached" });
      if (await champ.evaluate(e => e.id === "login-email")) { await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go"); }
      await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" });
      await sleep(800);
      d.p = p;
    }
    const attendre = async (p, fn, ms, arg) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(150); } return false; };
    const fini = (d, ms = 15000) => attendre(d.p, () => BA.Store.pendingCount() === 0 && BA.Store.status().sync === "ok", ms);
    const cacher = (d, v) => d.p.evaluate(v => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, v);
    try {
      for (const [nom, tel] of [["pc", false], ["tel", true], ["op", true]]) {
        const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: tel ? { width: 390, height: 844 } : { width: 1280, height: 860 }, isMobile: tel, hasTouch: tel });
        await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* ok */ } });
        for (const [u, file] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(file, "utf8") }));
        await f.attach(ctx, nom); await ctx.clock.setFixedTime(T);
        const d = { nom, ctx, p: null, eveille: true, coupe: 0 };
        await ouvrir(d); D.push(d);
        await d.p.evaluate(() => BA.Store.update(s => { s.settings.fuzz0 = 1; })); await fini(d);
      }
      // ce que la base contient au départ (rangée par l'appli)
      const d0 = dbDaily(f);
      Object.keys(d0).forEach(k => { const r = d0[k][4] || {}; exp.s[k] = r.s || 0; exp.x[k] = r.x || 0; });
      const vieuxJours = Object.keys(f.ba("hist").data.days).filter(k => k < jourBxl(T0 - 7 * DAY));
      const corrigeA = {}, suivi = {};
      const add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
      let uid = 0;

      for (let st = 0; st < STEPS; st++) {
        total.etapes++;
        D.forEach(d => { if (d.coupe && st >= d.coupe) { f.setOffline(d.nom, false); d.coupe = 0; L(d.nom + " : réseau revenu"); } });
        const eveilles = D.filter(d => d.eveille), dormeurs = D.filter(d => !d.eveille);
        let r = R();
        if (STRESS && R() < 0.15) r = 0.99;                    // essai sévère : plus de corrections dans la base
        if (r < 0.50 && eveilles.length) {                       // une opération
          const d = pick(eveilles), u = seed + "-" + (++uid), q = R();
          if (q < 0.35) {
            await d.p.evaluate(u => BA.Store.update(s => { (window.__fz = window.__fz || {})[u] = s.seq; BA.Model.addDaily(s, s.now, 4, { s: 1, r: 3 }); BA.Model.log(s, { k: "sale", n: 4, s: 11, y: "gris", q: 1, p: 3, u }); }), u);
            add(exp.s, jourBxl(T), 1); ventes.add(u); L(d.nom + " : vente " + u);
          } else if (q < 0.48) {
            const tt = T - (2 + Math.floor(R() * 5)) * DAY - Math.floor(R() * 10) * H;
            await d.p.evaluate(([u, tt]) => BA.Store.update(s => { (window.__fz = window.__fz || {})[u] = s.seq; BA.Model.addDaily(s, tt, 4, { s: 1, r: 3 }); BA.Model.log(s, { t: tt, k: "sale", n: 4, s: 12, y: "gris", q: 1, p: 3, u }); }), [u, tt]);
            add(exp.s, jourBxl(tt), 1); ventes.add(u); L(d.nom + " : vente EN RETARD " + u + " pour le " + jourBxl(tt));
          } else if (q < 0.65) {
            const idr = await d.p.evaluate(() => { let id; BA.Store.update(s => { id = s.seq; BA.Model.addDaily(s, s.now, 4, { x: 1 }); }); return id; });
            add(exp.x, jourBxl(T), 1); L(d.nom + " : retrait n°" + idr);
          } else if (q < 0.88) {
            await d.p.evaluate(u => BA.Store.update(s => { (window.__fz = window.__fz || {})[u] = s.seq; s.settings.fz = Object.assign({}, s.settings.fz); s.settings.fz[u] = (s.settings.fz[u] || 0) + 1; }), u);
            fz.add(u); L(d.nom + " : réglage " + u);
          } else {
            await d.p.evaluate(u => BA.Store.update(s => { (window.__fz = window.__fz || {})[u] = s.seq; BA.Model.addEvent(s, 4, "MACHINE_EVENT", { code: "EJT", title: "Essai " + u, expl: "", gr: "i", active: false, count: 1, when: "", until: s.now + 3600000, key: "fz" + u }); }), u);
            alertes.add("fz" + u); L(d.nom + " : alerte " + u);
          }
          total.ops++;
          { const id = await d.p.evaluate(u => (window.__fz || {})[u], u); if (id) log[log.length - 1] += " n°" + id; }
          if (R() < 0.6) await fini(d, 8000);
        } else if (r < 0.64) {                                    // le temps avance
          const dt = pick([5 * MIN, 40 * MIN, 3 * H, 9 * H, 20 * H, 26 * H]);
          T = Math.min(TMAX, T + dt);
          for (const d of eveilles) await d.ctx.clock.setFixedTime(T);
          L("le temps avance de " + Math.round(dt / MIN) + " min");
        } else if (r < 0.71 && eveilles.length > 1) {             // un appareil s'endort (ni réseau ni relecture ; son heure s'arrête)
          const d = pick(eveilles); d.eveille = false; f.setOffline(d.nom, true); await cacher(d, true); L(d.nom + " s'endort");
        } else if (r < 0.80 && dormeurs.length) {                 // un appareil se réveille (et écrit parfois AVANT de relire)
          const d = pick(dormeurs); await d.ctx.clock.setFixedTime(T); f.setOffline(d.nom, false); d.coupe = 0; await cacher(d, false); d.eveille = true;
          if (R() < 0.5) {
            const u = seed + "-" + (++uid);
            await d.p.evaluate(u => BA.Store.update(s => { (window.__fz = window.__fz || {})[u] = s.seq; BA.Model.addDaily(s, s.now, 4, { s: 1, r: 3 }); BA.Model.log(s, { k: "sale", n: 4, s: 11, y: "gris", q: 1, p: 3, u }); }), u);
            add(exp.s, jourBxl(T), 1); ventes.add(u); total.ops++; L(d.nom + " se réveille et vend tout de suite " + u);
          } else L(d.nom + " se réveille");
        } else if (r < 0.86 && eveilles.length) {                 // coupure de réseau (1 à 3 étapes), l'appli reste ouverte
          const d = pick(eveilles); if (!d.coupe) { f.setOffline(d.nom, true); d.coupe = st + 1 + Math.floor(R() * 3); L(d.nom + " : réseau coupé"); }
        } else if (r < 0.90 && eveilles.length) {                 // la réponse d'une écriture se perd (écrite, pas confirmée)
          const d = pick(eveilles); f.device(d.nom).dropNext = 1; L(d.nom + " : la prochaine réponse se perdra");
        } else if (r < 0.95 && eveilles.length) {                 // page rechargée (la copie de l'appareil reste)
          // Dans la vraie appli, une modification en attente au rechargement est soit une ACTION (rejouée : desc), soit recalculée
          // (relevés : retraités, entretien) ; celles de cet essai ne sont ni l'une ni l'autre (mises de côté au rechargement).
          // On attend donc qu'elles soient envoyées ; sinon pas de rechargement. (Rejeu des actions : essais v5.25.)
          const d = pick(eveilles.filter(x => !x.coupe).length ? eveilles.filter(x => !x.coupe) : eveilles);
          if (!d.coupe) {
            if (await d.p.evaluate(() => BA.Store.pendingCount())) await fini(d, 8000);
            if (await d.p.evaluate(() => BA.Store.pendingCount())) L(d.nom + " : rechargement remis (envoi en attente)");
            else {
              await d.p.close(); await ouvrir(d);
              L(d.nom + " : page rechargée" + (await d.p.evaluate(() => !!BA.Store.status().lost) ? " — COPIE MISE DE CÔTÉ" : ""));
            }
          }
        } else if (vieuxJours.length) {                           // correction faite directement dans la base
          const j = pick(vieuxJours), v = Math.floor(R() * 20);
          if (corriger(f, j, v)) { exp.x[j] = v; corrigeA[j] = 1; delete suivi[j]; L("CORRECTION dans la base : retraits du " + j + " = " + v + " (hist v" + f.ba("hist").version + ")"); }
        }
        await sleep(150 + Math.floor(R() * 300));
        for (const j of Object.keys(corrigeA)) {
          const h = f.ba("hist"), m = f.ba("main"), vh = h.data.days[j] && h.data.days[j][4] ? h.data.days[j][4].x : null, vm = m.data.daily && m.data.daily[j] && m.data.daily[j][4] ? m.data.daily[j][4].x : null;
          const vu = vm != null ? vm : vh, cle = vh + "/" + vm;
          if (vu !== exp.x[j] && suivi[j] !== cle) { suivi[j] = cle; L("SUIVI " + j + " : base " + vu + " (hist " + vh + " v" + h.version + " par " + h.updated_by + ", présent " + vm + " v" + m.version + " par " + m.updated_by + ") au lieu de " + exp.x[j]); }
        }
      }

      // ---------- fin : tout le monde se réveille et se synchronise ----------
      for (const d of D) {
        f.setOffline(d.nom, false); d.coupe = 0; f.device(d.nom).dropNext = 0;
        await d.ctx.clock.setFixedTime(T);
        if (!d.eveille) { await cacher(d, false); d.eveille = true; }
      }
      for (let tour = 0; tour < 4; tour++) {
        for (const d of D) { await d.p.evaluate(() => BA.Store.pull()).catch(() => {}); await fini(d, 20000); }
        await sleep(700);
      }
      // ---------- vérifications ----------
      const verifier = async () => {
      const pb = [];
      const v = (c, m) => { total.verifs++; if (!c) pb.push(m); };
      const db = dbDaily(f);
      const jours = new Set([...Object.keys(exp.s), ...Object.keys(exp.x), ...Object.keys(db)]);
      for (const k of jours) {
        const r = (db[k] && db[k][4]) || {};
        v((r.s || 0) === (exp.s[k] || 0), "A. base, ventes du " + k + " : " + (r.s || 0) + " au lieu de " + (exp.s[k] || 0));
        v((r.x || 0) === (exp.x[k] || 0), "A. base, retraits du " + k + " : " + (r.x || 0) + " au lieu de " + (exp.x[k] || 0));
      }
      const m = f.ba("main").data;
      const fzDb = m.settings && m.settings.fz || {};
      for (const u of fz) v(fzDb[u] === 1, "C. réglage " + u + " dans la base : " + fzDb[u]);
      v(Object.keys(fzDb).length === fz.size, "C. réglages en trop dans la base : " + (Object.keys(fzDb).length - fz.size));
      const jdb = f.baState.filter(r => estJour(r.id)).flatMap(r => r.data.e || []).concat(m.journal || []);
      const nU = {}; jdb.forEach(e => { if (e && e.u) nU[e.u] = (nU[e.u] || 0) + 1; });
      for (const u of ventes) v(nU[u] === 1, "D. vente " + u + " dans le journal de la base : " + (nU[u] || 0) + " fois");
      const evDb = (m.events || []).concat(((f.ba("evts") || {}).data || {}).evs || []);
      const nE = {}; evDb.forEach(e => { if (e && e.key) nE[e.key] = (nE[e.key] || 0) + 1; });
      for (const k of alertes) v(nE[k] === 1, "D. alerte " + k + " dans la base : " + (nE[k] || 0) + " fois");
      v(coherent(f), "E. signatures incohérentes (main.h / hist.sig / main.hp)");
      for (const d of D) {
        const r = await d.p.evaluate(([jours, ventes, alertes, fz]) => {
          const s = BA.Store.get(), out = { pending: BA.Store.pendingCount(), s: {}, x: {}, u: {}, e: {}, fz: {} };
          jours.forEach(k => { const r = (s.daily[k] && s.daily[k][4]) || {}; out.s[k] = r.s || 0; out.x[k] = r.x || 0; });
          s.journal.forEach(e => { if (e.u) out.u[e.u] = (out.u[e.u] || 0) + 1; });
          s.events.forEach(e => { if (e.key && e.key.indexOf("fz") === 0) out.e[e.key] = (out.e[e.key] || 0) + 1; });
          fz.forEach(u => { out.fz[u] = (s.settings.fz || {})[u]; });
          return out;
        }, [[...jours], [...ventes], [...alertes], [...fz]]);
        v(r.pending === 0, "B. " + d.nom + " : " + r.pending + " modification(s) jamais envoyée(s)");
        for (const k of jours) {
          const dbr = (db[k] && db[k][4]) || {};
          v(r.s[k] === (dbr.s || 0) && r.x[k] === (dbr.x || 0), "B. " + d.nom + " ≠ base le " + k + " : ventes " + r.s[k] + "/" + (dbr.s || 0) + ", retraits " + r.x[k] + "/" + (dbr.x || 0));
        }
        for (const u of ventes) v(r.u[u] === 1, "D. " + d.nom + " : vente " + u + " " + (r.u[u] || 0) + " fois dans son journal");
        for (const k of alertes) v(r.e[k] === 1, "D. " + d.nom + " : alerte " + k + " " + (r.e[k] || 0) + " fois");
        for (const u of fz) v(r.fz[u] === 1, "C. " + d.nom + " : réglage " + u + " = " + r.fz[u]);
      }
      v(errs.length === 0, "F. erreurs JavaScript : " + errs.slice(0, 3).join(" | "));
      return pb;
      };
      let pb = await verifier(), reprise = false;
      if (pb.length) {                                         // une action automatique pouvait être en cours : un tour de plus, puis on revérifie
        for (let tour = 0; tour < 2; tour++) { for (const d of D) { await d.p.evaluate(() => BA.Store.pull()).catch(() => {}); await fini(d, 20000); } await sleep(1500); }
        const pb1 = pb; pb = await verifier(); reprise = !pb.length;
        if (reprise) console.log("  (scénario " + seed + " : juste après la fin, " + pb1.length + " écart(s) passager(s), ex. " + pb1[0] + " ; tout est juste après un tour de plus)");
      }
      total.sc++;
      if (pb.length) {
        const num = l => { const m = / n°(\d+)/.exec(l); return m ? Number(m[1]) : null; };
        const ids = log.map(num).filter(Boolean), app = new Set((f.ba("main").data.applied || []).map(Number));
        const dbl = ids.filter((x, i) => ids.indexOf(x) !== i);
        const etiq = x => (Math.floor(x / 1024) % 4096);
        pb.push("diagnostic : numéros en double " + JSON.stringify(dbl) + " ; étiquettes (tag) par appareil " + JSON.stringify(log.filter(num).map(l => l.split(" ")[3] + ":" + etiq(num(l)))));
        echecs.push({ seed, pb, log });
        console.log("  ÉCHEC  scénario " + seed + " : " + pb.length + " problème(s), ex. : " + pb.slice(0, 4).join(" ; "));
        console.log("         fin du déroulé : " + log.slice(-14).join(" | "));
      } else { total.ok++; console.log("  OK     scénario " + seed + " (" + log.length + " étapes, " + ventes.size + " ventes, " + fz.size + " réglages, " + alertes.size + " alertes, " + log.filter(l => /RETARD/.test(l)).length + " ventes en retard, " + log.filter(l => /s'endort/.test(l)).length + " sommeils, " + log.filter(l => /CORRECTION/.test(l)).length + " corrections)"); }
    } catch (e) {
      echecs.push({ seed, pb: ["plantage de l'essai : " + (e.message || e)], log });
      console.log("  ÉCHEC  scénario " + seed + " : plantage de l'essai : " + (e.message || e).slice(0, 300));
    } finally {
      for (const d of D) await d.ctx.close().catch(() => {});
    }
  }
  await browser.close(); srv.close();
  console.log("\n" + total.sc + " scénarios, " + total.etapes + " étapes, " + total.ops + " opérations, " + total.verifs + " vérifications : " + (echecs.length ? echecs.length + " scénario(s) en ÉCHEC (graines " + echecs.map(e => e.seed).join(", ") + ")" : "TOUT EST OK"));
  if (echecs.length) fs.writeFileSync(path.join(TESTS, "fuzz-echecs.json"), JSON.stringify(echecs, null, 1));
  process.exit(echecs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
