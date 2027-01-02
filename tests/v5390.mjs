// Essais de la v5.39.7 — COUPURES DE COURANT dans la vraie appli (Chromium, faux Supabase, données inventées
// sur le modèle de la machine #4 du 05/12 au 10/12/2026) :
//   1. fichiers : version 5.40.1 partout, textes v5.39 chargés (admin et opérateur), supabase/v539.sql ;
//   2. la table ba_coupures devient des alertes « Coupure de courant » : une par coupure, avec l'heure du BOÎTIER (dernier signe
//      de vie, retour du courant, durée au plus) ; les coupures d'avant la v5.39 et les anciennes vont dans les réglées, une récente
//      reste active quelques heures ; pas d'alerte pour un redémarrage du boîtier SEUL ; une coupure en attente du relevé qui suit
//      attend, puis arrive ; une seule fois même sur deux appareils et après rechargement ;
//   3. textes dans la page Alertes (FR, NL, EN), sur téléphone (375 px) aussi, et dans le détail du boîtier (Technique) ;
//   4. journal de la machine (horloge arrêtée) : avec la table, plus d'alerte « Coupure de courant enregistrée » sans heure pour
//      un relevé 4G ; sans la table (v539.sql pas encore passé) : comme avant, et l'appli marche ;
//   5. aucune erreur JavaScript.
// node v5390.mjs <dossier du site> <dossier des captures>
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");

const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5390");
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
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c || x === undefined ? "" : "  → " + JSON.stringify(x).slice(0, 900))); if (!c) ko++; };
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");

const now = Date.now(), H = 3600000, MIN = 60000, DAY = 86400000;
const iso = ms => new Date(ms).toISOString();
const DEV = "d0000000-0000-0000-0000-000000000004", MID = "FAS-BXZRNPD";
const USERS = [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" },
  { id: "99999999-2222-3333-4444-555555555555", email: "op@test.be", password: "Secret-123", meta: { role: "operator" } }];
const lot = (id, qty) => ({ id, qty, date: now - 10 * H });
const etat = () => ({
  v: 1, hv: 1, seq: 5000, real: { v: 5, created: now - 9 * DAY }, daily: {}, epoch: "essai5390", moves: [], thr48: true, orders: [], missions: [], interventions: [], journal: [], applied: [], events: [],
  machines: [{ id: MID, num: 4, street: "Melrose", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: 4.5,
    sels: [11, 15, 19].map((n, k) => ({ n, cap: 99, lots: [lot(100 + k, 60)], type: ["blanc", "gris", "sandwich"][k], price: 3 })),
    lastSale: null, lastSeen: now - 3 * H, nextSale: null, tempUntil: null, powerUntil: null }],
  settings: { dayHour: 4, tempMax: 18, tempMin: 2, emptyPct: 0, thrHours: 48, ecouteMin: 15, salePrice: 3, cardFeePct: 1.5, fixedMonthly: 150, returnTargetPct: 5,
    forecast: { weeks: 8, hourly: "typical", source: "auto", minWeeks: 4, safetyPct: 15, weighting: "recent", manualWeeks: 8, anomalyHours: 3, excludeSpecial: true, nextVisitHours: 24, excludeAnomalies: true } },
  customTypes: [], dayDecisions: {}, profileManual: {}, calendar: []
});
// lignes de ba_coupures : 5 reprises (soirs d'avant, relevé d'avant → relevé qui la montre), la coupure d'aujourd'hui (boîtier et
// machine, 1 h 34 au plus), un redémarrage du boîtier SEUL, puis une coupure en attente du relevé qui suit
const soir = (j, h, m, s, dur) => { const t = now - j * DAY - ((now % DAY) - ((h * 60 + m) * MIN + s * 1000)); return { depuis: iso(t - dur), retour: iso(t) }; };
const ligne = (id, o) => Object.assign({ id, device_id: DEV, machine_id: MID, boitier: null, machine: true, verifie: true, total: null, precis: false, cree_at: iso(now) }, o, { vu_at: o.vu_at || o.retour });
const COUPURES = () => [
  ligne(1, Object.assign(soir(5, 23, 40, 21, 138000), { total: 1 })),
  ligne(2, Object.assign(soir(4, 21, 48, 4, 604000), { total: 2 })),
  ligne(3, Object.assign(soir(3, 22, 35, 27, 106000), { total: 3 })),
  ligne(4, Object.assign(soir(2, 22, 2, 32, 136000), { total: 4 })),
  ligne(5, Object.assign(soir(1, 21, 56, 12, 111000), { total: 5 })),
  ligne(6, { depuis: iso(now - 95 * MIN), retour: iso(now - 61 * MIN), vu_at: iso(now - 60 * MIN), boitier: true, machine: true, total: 6, precis: true }),
  ligne(7, { depuis: iso(now - 100 * MIN), retour: iso(now - 99 * MIN), vu_at: iso(now - 98 * MIN), boitier: true, machine: false, total: null, precis: true }),
  ligne(8, { depuis: iso(now - 20 * MIN), retour: iso(now - 3 * MIN), vu_at: iso(now - 2 * MIN), boitier: true, machine: null, verifie: false, total: null, precis: true })
];
const POW = n => Array.from({ length: n }, () => "MA5*POW OFF*261204*1311\r\nMA5*POW ON*261204*1311\r\n").join("");
const RELEVE = (ventes, pairs, partiel) => ["DXS*FAS000000001*VA*V1/6*1", "ST*001*0001", "ID1*FAS000000001* FASTER     *0089* *+120*", "ID5*261204*1311",
  `VA1*${ventes * 300}*${ventes}*${ventes * 300}*${ventes}*0**0`, `PA1*11*300*1100*0**1**0*99`, `PA2*${ventes}*${ventes * 300}*${ventes}`, `LA1*0*11*300*${ventes}*${ventes}`,
  "EA3*0*261204*1311**261204*1311***23187*0"].join("\r\n") + "\r\n" + POW(pairs) + "MA5*TEMPER*261204*1311*+149\r\n" + (partiel ? "MA5*BOITIER*PARTIEL\r\n" : "") + "SE*20*001*0001\r\nDXE*1*1\r\n";   // sans G85 (contrôle non calculé ici)

(async () => {
  console.log("== 1. Fichiers");
  ok("version 5.40.1 partout (config, sw, index, operateur)", /version: "5\.40\.1"/.test(lire("js/config.js")) && /v5\.40\.1/.test(lire("sw.js")) && !/\?v=5\.38\./.test(lire("index.html") + lire("operateur.html")));
  ok("textes v5.39 chargés dans l'admin ET l'opérateur (après ceux de la v5.36.0)", ["index.html", "operateur.html"].every(f => { const h = lire(f); return h.includes('js/i18n-v539.js?v=5.40.1') && h.indexOf("i18n-v539.js") > h.indexOf("i18n-v5360.js"); }));
  ok("supabase/v539.sql : table ba_coupures, lecture seule pour les comptes, reprise", /create table if not exists public\.ba_coupures/.test(lire("supabase/v539.sql")) && /grant select on public\.ba_coupures to authenticated/.test(lire("supabase/v539.sql")) && /insert into public\.ba_coupures/.test(lire("supabase/v539.sql")));
  ok("fonction ingest : coupures notées et notifiées", /async function suivreCoupures/.test(lire("supabase/functions/ingest/index.ts")) && /type: "coupure"/.test(lire("supabase/functions/ingest/index.ts")));

  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch(); const errs = [];
  const fake = new FakeSupabase({ boitiers: true, users: USERS });
  fake.baState = [{ id: "main", version: 3, data: etat(), updated_at: iso(now) }];
  fake.t.machines = [{ id: MID, name: "Melrose", city: "Antwerpen", serial: null, model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
  fake.t.devices.push({ id: DEV, name: "Melrose", machine_id: MID, key_hash: "a".repeat(64), last_seen: iso(now - 2 * MIN), created_at: "2026-10-27T10:00:00Z",
    info: { fw: "1.7.0 1NCE UDP", mode: 0, stok: true, st: "ok", hb: 30, rd: 60, ec: 900, lok: Math.floor((now - MIN) / 1000), rssi: 31, op: "20610", seq: 2, up: 677, lu: 1, ko: 0, pw: 6 } });
  fake.t.ba_coupures = COUPURES();
  async function appareil(nom, page, opts = {}) {
    const ctx = await browser.newContext(Object.assign({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: { width: 1440, height: 900 } }, opts.ctx || {}));
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_mode", "classic"); localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await (opts.fake || fake).attach(ctx, nom);
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nom + " : " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/WebSocket|Failed to load resource/.test(m.text())) errs.push(nom + " : " + m.text()); });
    await p.goto(URL0 + page);
    await p.waitForSelector("#login-email", { timeout: 20000 });
    await p.fill("#login-email", opts.email || "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go");
    await p.waitForSelector(opts.wait || "#app-nav button", { timeout: 40000, state: "attached" });
    await sleep(2500);
    return { p, ctx };
  }
  const tour = async p => { await p.evaluate(() => BA.Boitiers.refresh(true)); await sleep(600); };
  const cuts = p => p.evaluate(() => BA.Store.get().events.filter(e => e.code === "POWER_CUT").map(e => ({ key: e.key, t: e.t, resolved: !!e.resolved, resolvedAt: e.resolvedAt, level: e.level, d: e.data }))
    .sort((a, b) => a.d.ret - b.d.ret));

  console.log("\n== 2. La table devient des alertes « Coupure de courant »");
  const A = await appareil("pc", "index.html");
  await tour(A.p);
  let c = await cuts(A.p);
  ok("6 alertes : les 5 soirs d'avant + aujourd'hui ; aucune pour le redémarrage du boîtier seul ; celle en attente attend", c.length === 6 && c.map(x => x.key).join() === "c1,c2,c3,c4,c5,c6", c.map(x => x.key));
  ok("chaque alerte porte l'heure du retour du courant (heure du boîtier), pas l'heure de traitement", c.every((x, i) => x.t === Date.parse(COUPURES()[i].retour)), c.map(x => [x.t, x.d.ret]));
  ok("données : dernier signe de vie, retour, boîtier, machine, précise", c[5].d.dep === now - 95 * MIN && c[5].d.ret === now - 61 * MIN && c[5].d.boite === true && c[5].d.conf === true && c[5].d.precis === true && c[0].d.precis === false && c[0].d.boite === null, [c[0].d, c[5].d]);
  ok("les 5 d'avant la v5.39 : dans les réglées (au retour du courant) ; celle d'aujourd'hui (il y a 1 h) : active quelques heures (gravité « à surveiller »)",
    c.slice(0, 5).every(x => x.resolved && x.resolvedAt === x.d.ret) && !c[5].resolved && c[5].level === "warn" && c[5].d.until === now - 61 * MIN + 6 * H, c.map(x => [x.key, x.resolved, x.d.until]));
  let m = await A.p.evaluate(() => BA.Store.get().machines[0].cutId);
  ok("repère de la machine sur le redémarrage du boîtier seul (7) : la coupure en attente (8) n'est pas sautée", m === 7, m);
  await tour(A.p); await tour(A.p);
  ok("tours suivants : aucune alerte en double", (await cuts(A.p)).length === 6);
  // le relevé qui suit le redémarrage arrive : la machine a noté la coupure ; le boîtier a envoyé quelque chose (last_seen change)
  Object.assign(fake.t.ba_coupures.find(x => x.id === 8), { verifie: true, machine: true, total: 7 });
  fake.t.devices[0].last_seen = iso(Date.now());
  await tour(A.p);
  c = await cuts(A.p);
  ok("coupure en attente devenue sûre (relevé suivant) : 7e alerte, active", c.length === 7 && c[6].key === "c8" && !c[6].resolved && c[6].d.conf === true, c.map(x => [x.key, x.resolved]));
  m = await A.p.evaluate(() => BA.Store.get().machines[0].cutId);
  ok("repère avancé à 8", m === 8, m);
  // nouvelle coupure de la machine seule (boîtier resté allumé), lue grâce au message du boîtier
  fake.t.ba_coupures.push(ligne(9, { depuis: iso(Date.now() - 3 * MIN), retour: iso(Date.now() - MIN), boitier: false, machine: true, total: 8, precis: true }));
  fake.t.devices[0].last_seen = iso(Date.now() + 1000);
  await tour(A.p);
  c = await cuts(A.p);
  ok("machine coupée, boîtier allumé : 8e alerte", c.length === 8 && c[7].key === "c9" && c[7].d.boite === false, c.map(x => x.key));
  const reqs = fake.requests.filter(r => /ba_coupures/.test(r.url || r.path || ""));
  ok("lecture des coupures : seulement les nouvelles (ou en attente) après la 1re fois", reqs.length === 0 || reqs.slice(1).every(r => /id=gt\.|or=/.test(decodeURIComponent(r.url || r.path || ""))), reqs.map(r => r.url || r.path).slice(0, 6));

  console.log("\n== 3. Textes");
  await A.p.evaluate(() => { BA.Shell.state.alertFilter = "all"; BA.Shell.state.alertCat = "all"; BA.Shell.go("alerts"); }); await sleep(700);
  let txt = await A.p.innerText("#app-main");
  // heure belge « hh:mm:ss » (comme l'appli et la notification : début arrondi vers le bas, fin vers le haut, à la seconde sous 1 h)
  const hms = ms => { const p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; }); return p.hour + ":" + p.minute + ":" + p.second; };
  const bas = ms => Math.floor(ms / 1000) * 1000, haut = ms => Math.ceil(ms / 1000) * 1000;
  ok("titre « Coupure de courant »", (txt.match(/Coupure de courant\b(?! enregistrée)/g) || []).length >= 8, (txt.match(/Coupure de courant.*/g) || []).slice(0, 3));
  ok("aujourd'hui : boîtier et machine sans courant, dernier signe de vie, retour (à la seconde : moins d'1 h), 34 min au plus",
    new RegExp("Le boîtier et la machine ont été sans courant\\. Dernier signe de vie : \\d\\d/\\d\\d " + hms(bas(now - 95 * MIN)) + " ; courant revenu à " + hms(haut(now - 61 * MIN)) + "\\. Durée : 34 min " + String(Math.round((haut(now - 61 * MIN) - bas(now - 95 * MIN)) / 1000) % 60).padStart(2, "0") + " s au plus\\.").test(txt), txt.match(/Le boîtier et la machine.*/));
  ok("soirs d'avant : coupure notée entre le message d'avant et le relevé qui la montre, à la seconde (mêmes heures et durée que la notification)",
    /La machine a noté une coupure entre \d\d\/\d\d 22:54:21 \(message reçu juste avant\) et 22:56:12 \(relevé qui la montre\) : 1 min 51 s au plus\./.test(txt)
    && /entre \d\d\/\d\d 22:38:00 \(message reçu juste avant\) et 22:48:04 \(relevé qui la montre\) : 10 min 04 s au plus\./.test(txt), txt.match(/La machine a noté une coupure.*/g));
  ok("machine coupée, boîtier resté allumé", /La machine a été coupée entre \d\d\/\d\d \d\d:\d\d:\d\d et \d\d:\d\d:\d\d \(2 min 0[01] s au plus\)\. Le boîtier est resté allumé\./.test(txt), txt.match(/La machine a été coupée.*/));
  await A.p.screenshot({ path: path.join(OUT, "alertes-fr.png"), fullPage: false });
  await A.p.evaluate(() => { BA.I18n.set("nl", "admin"); BA.Shell.go("alerts"); }); await sleep(600);
  txt = await A.p.innerText("#app-main");
  ok("néerlandais", /Stroomonderbreking/.test(txt) && /Het kastje en de automaat waren zonder stroom\. Laatste teken van leven: /.test(txt), txt.match(/Stroomonderbreking.*/));
  await A.p.evaluate(() => { BA.I18n.set("en", "admin"); BA.Shell.go("alerts"); }); await sleep(600);
  txt = await A.p.innerText("#app-main");
  ok("anglais", /Power cut/.test(txt) && /The box and the machine had no power\. Last sign of life: /.test(txt), txt.match(/Power cut.*/));
  await A.p.evaluate(() => { BA.I18n.set("fr", "admin"); BA.Shell.go("technique"); }); await sleep(700);
  await A.p.click("[data-tq-tab=boxes]"); await sleep(500);
  txt = await A.p.innerText("#app-main");
  ok("détail du boîtier : liste des coupures et redémarrages (le redémarrage seul y est)", /Coupures de courant et redémarrages/.test(txt) && /redémarrage du boîtier seul \(pas de coupure de la machine\)/.test(txt) && /boîtier et machine sans courant/.test(txt) && /machine coupée, boîtier allumé/.test(txt) && /Heures données par le boîtier : dernier signe de vie, puis retour\./.test(txt) && !/horloge de la machine/.test(txt), txt.match(/Coupures de courant[\s\S]{0,600}/));
  ok("détail du boîtier : début, fin et durée comme la notification (10/12 soir d'avant : 22:38:00 → 22:48:04 · 10 min 04 s)",
    /\d\d\/\d\d 22:38:00 → 22:48:04 · 10 min 04 s au plus — coupure notée par la machine/.test(txt) && new RegExp("\\d\\d/\\d\\d " + hms(bas(now - 95 * MIN)) + " → " + hms(haut(now - 61 * MIN)) + " · 34 min \\d\\d s au plus — boîtier et machine sans courant").test(txt), txt.match(/\d\d\/\d\d [\d:]+ → .*/g));
  await A.p.screenshot({ path: path.join(OUT, "technique-boitier.png"), fullPage: false });
  await A.p.locator(".bx-cuts").first().screenshot({ path: path.join(OUT, "technique-coupures.png") });

  // v5.39.7 : machine « impossible à dire » (null) : 4 s = redémarrage du boîtier seul (pas d'alerte) ; 41 s = courant absent (alerte, « coupure probable »)
  fake.t.ba_coupures.push(ligne(10, { depuis: iso(Date.now() - 6 * MIN), retour: iso(Date.now() - 6 * MIN + 4000), boitier: true, machine: null, total: null, precis: true }));
  fake.t.ba_coupures.push(ligne(11, { depuis: iso(Date.now() - 5 * MIN), retour: iso(Date.now() - 5 * MIN + 41000), boitier: true, machine: null, total: null, precis: true }));
  fake.t.devices[0].last_seen = iso(Date.now() + 2000);
  await tour(A.p);
  c = await cuts(A.p);
  ok("machine « impossible à dire » : 4 s = pas d'alerte ; 41 s = 9e alerte « coupure probable »", c.length === 9 && c.some(x => x.key === "c11" && x.d.conf === null) && !c.some(x => x.key === "c10"), c.map(x => x.key));
  const titres = await A.p.evaluate(() => [...document.querySelectorAll(".ev-head b")].map(x => x.textContent.trim()));
  ok("41 s : titre « Coupure de courant » (jamais « Redémarrage du boîtier »)", !titres.includes("Redémarrage du boîtier"), titres.slice(0, 5));

  console.log("\n== 4. Deuxième appareil (téléphone de l'opérateur) et rechargement : pas de doublon");
  const T = await appareil("tel-op", "operateur.html", { email: "op@test.be", wait: "body", ctx: { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true } });
  await sleep(1500);
  await T.p.evaluate(() => BA.Boitiers && BA.Boitiers.refresh(true)); await sleep(1500);
  const cT = await T.p.evaluate(() => BA.Store.get().events.filter(e => e.code === "POWER_CUT").length);
  ok("opérateur : voit les 9 alertes (même données), n'en crée pas d'autre", cT === 9, cT);
  await A.p.reload(); await A.p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" }); await sleep(2500); await tour(A.p);
  ok("PC rechargé : toujours 9 alertes", (await cuts(A.p)).length === 9);
  const opTxt = await T.p.evaluate(() => { const s = BA.Store.get(); const e = s.events.find(x => x.code === "POWER_CUT" && x.key === "c9"); return e ? BA.UI.eventHtml(s, e, false) : ""; });
  ok("opérateur : texte de l'alerte", /Coupure de courant/.test(opTxt) && /Le boîtier est resté allumé/.test(opTxt), opTxt.slice(0, 300));
  const larg = await T.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  ok("téléphone 375 px : rien ne dépasse", larg);

  console.log("\n== 5. Journal de la machine (horloge arrêtée) : avec et sans la table");
  // pow2 : lignes « POW » du 2e relevé (par défaut : horloge arrêtée) ; cuts : lignes de ba_coupures
  async function relevesDansMonde(avecTable, pow2, cuts, id5, temp2) {
    const f = new FakeSupabase({ boitiers: true, users: USERS });
    f.baState = [{ id: "main", version: 3, data: etat(), updated_at: iso(now) }];
    f.t.machines = [{ id: MID, name: "Melrose", city: "Antwerpen", serial: null, model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
    f.t.devices.push({ id: DEV, name: "Melrose", machine_id: MID, key_hash: "b".repeat(64), last_seen: iso(now - MIN), created_at: "2026-10-27T10:00:00Z", info: { fw: "1.7.0 1NCE UDP", mode: 0, stok: true, st: "ok", hb: 30 } });
    if (avecTable) f.t.ba_coupures = cuts || [];
    const W = await appareil((avecTable ? "avec" : "sans") + (pow2 ? "-heure" : ""), "index.html", { fake: f });
    f.t.device_reports.push({ id: 1, device_id: DEV, machine_id: MID, raw: RELEVE(100, 5, false), role: "boitier", received_at: iso(now - 30 * MIN) });
    await tour(W.p);
    f.t.device_reports.push({ id: 2, device_id: DEV, machine_id: MID, raw: (pow2 ? RELEVE(101, 0, true).replace("MA5*TEMPER", pow2 + "MA5*TEMPER") : RELEVE(101, 6, true)).replace(/ID5\*[^\r\n]*/, x => id5 ? "ID5*" + id5 : x).replace("*1311*+149", x => temp2 ? "*1311*" + temp2 : x), role: "boitier", received_at: iso(now - 10 * MIN) });
    f.t.devices[0].last_seen = iso(now);
    await tour(W.p); await sleep(500);
    const r = await W.p.evaluate(() => { const s = BA.Store.get(); return { rid: (s.machines[0].g4 || {}).rid, log: s.events.filter(e => e.code === "POWER_LOG").map(e => [!!e.resolved, e.level]), inst: BA.Boitiers.coupuresInstallees(), ventes: s.journal.filter(j => j.k === "sale").length,
      chaud: s.events.filter(e => e.code === "TEMP_HIGH" && !e.resolved).map(e => e.data.temp), temp: s.machines[0].temp, textes: s.events.filter(e => e.code === "POWER_LOG").map(e => BA.UI.eventHtml(s, e, false).replace(/<[^>]*>/g, " ")), cut: s.events.filter(e => e.code === "POWER_CUT").length, o: Object.values(s.daily).reduce((n, d) => n + ((d["4"] || {}).o || 0), 0) }; });
    await W.ctx.close();
    return r;
  }
  const avec = await relevesDansMonde(true), sans = await relevesDansMonde(false);
  ok("deux relevés traités dans les deux cas, même vente comptée", avec.rid === 2 && sans.rid === 2 && avec.ventes === 1 && sans.ventes === 1, [avec, sans]);
  ok("avec la table : la coupure sans heure du 2e relevé ne fait PAS d'alerte « enregistrée » (seulement le journal du 1er relevé, réglé)", avec.inst === true && avec.log.length === 5 && avec.log.every(x => x[0]), avec);
  ok("sans la table (v539.sql pas passé) : comme avant (6e alerte « enregistrée »), et l'appli marche", sans.inst === false && sans.log.length === 6, sans);
  // v5.39.9 : l'horloge de la machine marche (pile changée le 30/12/2026) : ses coupures ont une vraie heure. Avant : deux alertes
  // pour la même coupure (« Coupure de courant » du boîtier et « enregistrée » de la machine), comme le 31/12 à 01:41
  const jm = ms => { const d = new Date(ms), z = n => String(n).padStart(2, "0"); return [z(d.getFullYear() % 100) + z(d.getMonth() + 1) + z(d.getDate()), z(d.getHours()) + z(d.getMinutes())]; };
  const [d1, h1] = jm(now - 40 * MIN), [d2, h2] = jm(now - 28 * MIN), vraie = `MA5*POW OFF*${d1}*${h1}\r\nMA5*POW ON*${d2}*${h2}\r\n`;
  const uneCoupure = [ligne(21, { depuis: iso(now - 41 * MIN), retour: iso(now - 28 * MIN), vu_at: iso(now - 27 * MIN), boitier: true, machine: true, total: 1, precis: true })];
  const heureAvec = await relevesDansMonde(true, vraie, uneCoupure), heureSans = await relevesDansMonde(false, vraie);
  ok("horloge qui marche, avec la table : UNE seule alerte pour la coupure (« Coupure de courant », heures du boîtier)", heureAvec.cut === 1 && heureAvec.log.length === 5, heureAvec);
  ok("… et ses 12 minutes comptent toujours dans les jours anormaux (prévisions)", Math.abs(heureAvec.o - 0.2) < 0.011 && Math.abs(heureSans.o - 0.2) < 0.011, [heureAvec.o, heureSans.o]);
  ok("horloge qui marche, sans la table : l'alerte « enregistrée » de la machine reste", heureSans.cut === 0 && heureSans.log.length === 6, heureSans);
  // coupure de moins d'une minute, horloge en marche : arrêt et retour à la même minute (avant : « son horloge était arrêtée », faux)
  const courte = `MA5*POW OFF*${d1}*${h1}\r\nMA5*POW ON*${d1}*${h1}\r\n`, hd = d1.slice(4) + "/" + d1.slice(2, 4) + "/20" + d1.slice(0, 2) + " " + h1.slice(0, 2) + ":" + h1.slice(2);
  const cMarche = await relevesDansMonde(false, courte, null, `${d2}*${h2}`), cArret = await relevesDansMonde(false, courte, null, `${d1}*${h1}`), cDeux = await relevesDansMonde(false, courte + courte, null, `${d2}*${h2}`);
  ok("coupure de moins d'une minute, horloge en marche : « moins d'une minute, vers … »", cMarche.log.length === 6 && cMarche.textes.filter(x => x.includes("La machine a été sans courant moins d'une minute, vers " + hd + " (horloge de la machine).")).length === 1, cMarche.textes.slice(-1));
  ok("… horloge vraiment arrêtée (la machine donne encore cette heure) ou deux coupures à la même minute : « son horloge était arrêtée »", [cArret, cDeux].every(r => r.textes.filter(x => x.includes("son horloge était arrêtée (elle indiquait " + hd + ")")).length >= 1 && !r.textes.some(x => x.includes("moins d'une minute"))), [cArret.textes.slice(-1), cDeux.textes.slice(-1)]);
  // horloge arrêtée : toutes les températures ont la même heure ; une nouvelle valeur trop haute doit quand même alerter
  const chaud = await relevesDansMonde(true, null, null, null, "+195"), pareil = await relevesDansMonde(true);
  ok("horloge arrêtée : 19,5 °C après 14,9 °C (même heure écrite par la machine) → alerte température ; même valeur → rien", chaud.chaud.length === 1 && Number(chaud.chaud[0]) === 19.5 && Number(chaud.temp) === 19.5 && pareil.chaud.length === 0 && Number(pareil.temp) === 14.9, [chaud.chaud, chaud.temp, pareil.chaud, pareil.temp]);
  const tSans = await (async () => { const W = await appareil("sans-txt", "index.html", { fake: (() => { const f = new FakeSupabase({ boitiers: true, users: USERS }); f.baState = [{ id: "main", version: 3, data: Object.assign(etat(), { events: [{ id: 1, t: now - H, num: 4, code: "POWER_LOG", cat: "power", level: "warn", key: "p261204 1311|261204 1311", data: { off: "04/12/2026 13:11", on: "04/12/2026 13:11", key: "p261204 1311|261204 1311" }, resolved: true, resolvedAt: now - H, archived: false }, { id: 2, t: now - 2 * H, num: 4, code: "POWER_LOG", cat: "power", level: "warn", key: "pa|b", data: { off: "09/12/2026 22:54", on: "09/12/2026 22:56", key: "pa|b" }, resolved: true, resolvedAt: now - 2 * H, archived: false }] }), updated_at: iso(now) }]; f.t.machines = []; return f; })() });
    await W.p.evaluate(() => { BA.Shell.state.alertFilter = "all"; BA.Shell.state.alertCat = "all"; BA.Shell.go("alerts"); }); await sleep(600);
    const x = await W.p.innerText("#app-main"); await W.ctx.close(); return x; })();
  ok("ancienne alerte « enregistrée » sans heure : texte clair (horloge arrêtée)", /La machine a noté une coupure de courant dans son journal, sans heure fiable : son horloge était arrêtée \(elle indiquait 04\/12\/2026 13:11\)\./.test(tSans), tSans.match(/La machine a.*/g));
  ok("ancienne alerte avec vraies heures de la machine : texte d'avant", /La machine a été sans courant de 09\/12\/2026 22:54 à 09\/12\/2026 22:56 \(horloge de la machine\)\./.test(tSans), tSans.match(/La machine a.*/g));

  console.log("\n== 6. Erreurs");
  ok("aucune erreur JavaScript", errs.length === 0, errs.slice(0, 8));
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTout est OK"); process.exit(ko ? 1 : 0);
})();
