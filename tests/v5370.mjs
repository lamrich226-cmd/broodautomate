// Essais de la v5.37.0 — relevés ALLÉGÉS du boîtier v1.7 (seulement ce qui a changé, ligne « MA5*BOITIER*PARTIEL »)
// et mémoire des événements de chaque machine dans l'appli.
// La même suite de lectures de la machine (17 lectures inventées : ventes, porte, pannes, température, envoi perdu, panne qui
// quitte le journal, relevé complet du jour, « Lire maintenant », relevé de contrôle, coupure, panne terminée) arrive dans
// la VRAIE appli (Chromium, faux Supabase) de deux façons :
//   A. relevés COMPLETS à chaque fois (comme le boîtier v1.6) ;
//   B. relevés du boîtier v1.7 (logique de filtre.h : complet au début, puis allégés), en passant par allege_outil.cpp.
// À la fin, les deux appli doivent être IDENTIQUES : ventes (jour, total, stock), alertes (codes, nombres, réglées ou non),
// porte. Puis : relevé allégé lu par la page Technique (Journal → Voir) et mémoire « evm » enregistrée.
// node v5370.mjs <dossier du site> <dossier des captures>      (données inventées : aucune vraie donnée ici ; demande g++)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");

const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5370");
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

// ---------- la suite de lectures (relevés inventés) et ce que le boîtier v1.7 en envoie ----------
const ctxP = { console }; ctxP.window = ctxP; vm.createContext(ctxP);
vm.runInContext("var BA = window.BA = {};", ctxP);
vm.runInContext(lire("js/evadts-parser.js"), ctxP);
const P = vm.runInContext("BA.EvaDts", ctxP);
const { scenario } = await import(path.join(ROOT, "lilygo/essais/releves_inventes.mjs"));
const { etapes, UTC0 } = scenario(P);
const N = 17;                                                    // lectures 1 à 17 : toujours la même machine
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "v5370-"));
const exe = path.join(tmp, "allege_outil");
execFileSync("g++", ["-std=gnu++17", "-O1", "-I" + path.join(ROOT, "lilygo/broodautomate_lilygo"), path.join(ROOT, "lilygo/essais/allege_outil.cpp"), "-o", exe]);
const plan = etapes.slice(0, N).map((x, i) => {
  const f = path.join(tmp, `releve_${i + 1}.txt`); fs.writeFileSync(f, x.texte, "latin1");
  const o = Object.assign({ controle: 0, demande: 0, perdu: 0, oubli: 0, utc: UTC0 + i * 60 }, x.o);
  return `${f} controle=${o.controle} demande=${o.demande} utc=${o.utc} perdu=${o.perdu} oubli=${o.oubli}`;
}).join("\n") + "\n";
fs.writeFileSync(path.join(tmp, "plan.txt"), plan);
const res = execFileSync(exe, [path.join(tmp, "plan.txt"), tmp], { encoding: "utf8" }).trim().split("\n").map(l => /envoyer=1/.test(l));
// ce que le SERVEUR reçoit : les relevés envoyés et pas perdus en route
const recus = [];
for (let i = 0; i < N; i++) if (res[i] && !(etapes[i].o && etapes[i].o.perdu)) recus.push({ i, complet: etapes[i].texte, boitier: fs.readFileSync(path.join(tmp, `sortie_${i + 1}.txt`), "latin1") });

const now = Date.now(), H = 3600000, MIN = 60000, DAY = 86400000;
const DEV = "d0000000-0000-0000-0000-00000000000a", MID = "FAS-FAS000000001";
const USERS = [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" }];
const lot = (id, qty) => ({ id, qty, date: now - 10 * H });
const etat = () => ({
  v: 1, hv: 1, seq: 5000, real: { v: 5, created: now - 9 * DAY }, daily: {}, epoch: "essai5370", moves: [], thr48: true, orders: [], missions: [], interventions: [], journal: [], applied: [], events: [],
  machines: [{ id: MID, num: 1, street: "Rue Inventée 1", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: 4.5,
    sels: [11, 15, 19].map((n, k) => ({ n, cap: 99, lots: [lot(100 + k, 60)], type: ["blanc", "gris", "sandwich"][k], price: 3 })),
    lastSale: null, lastSeen: now - 3 * H, nextSale: null, tempUntil: null, powerUntil: null }],
  settings: { dayHour: 4, tempMax: 18, tempMin: 2, emptyPct: 0, thrHours: 48, ecouteMin: 15, salePrice: 3, cardFeePct: 1.5, fixedMonthly: 150, returnTargetPct: 5,
    forecast: { weeks: 8, hourly: "typical", source: "auto", minWeeks: 4, safetyPct: 15, weighting: "recent", manualWeeks: 8, anomalyHours: 3, excludeSpecial: true, nextVisitHours: 24, excludeAnomalies: true } },
  customTypes: [], dayDecisions: {}, profileManual: {}, calendar: []
});

(async () => {
  console.log("== 0. Fichiers");
  ok("version 5.40.1 partout (config, sw, index, operateur)", /version: "5\.40\.1"/.test(lire("js/config.js")) && /v5\.40\.1/.test(lire("sw.js")) && !/\?v=5\.37\./.test(lire("index.html") + lire("operateur.html")));
  ok("programme du boîtier (v2, qui garde les relevés allégés de la v1.7) et même liste de fichiers pour le .zip de Broodautomate", /FW_VERSION "2\.\d+\.\d+"/.test(lire("lilygo/broodautomate_lilygo/boitier.cpp")) && /"filtre\.h"/.test(lire("js/programme.js")) && !/memoire\.h/.test(lire("js/programme.js")));
  ok(`suite de lectures : ${N} lectures, ${recus.length} relevés reçus par le serveur (dont ${recus.filter(r => /MA5\*BOITIER\*PARTIEL/.test(r.boitier)).length} allégés)`, recus.length >= 13 && recus.filter(r => /MA5\*BOITIER\*PARTIEL/.test(r.boitier)).length >= 8);

  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const browser = await chromium.launch(); const errs = [];
  async function monde(nom, cle) {
    const fake = new FakeSupabase({ boitiers: true, users: USERS });
    fake.baState = [{ id: "main", version: 3, data: etat(), updated_at: new Date(now).toISOString() }];
    fake.t.machines = [{ id: MID, name: "Rue Inventée 1", city: "Antwerpen", serial: null, model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
    fake.t.devices.push({ id: DEV, name: "Boîtier essai", machine_id: MID, key_hash: "a".repeat(64), last_seen: new Date(now - 2 * MIN).toISOString(), created_at: "2026-10-27T10:00:00Z",
      info: { fw: "1.7.0 1NCE UDP", mode: 0, stok: true, st: "ok", hb: 30, rd: 60, ec: 900, lok: Math.floor((now - MIN) / 1000), rssi: 18, op: "20601", seq: 10, up: 7200, lu: 2, ko: 0 } });
    const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_mode", "classic"); localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, nom);
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nom + " : " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/WebSocket|Failed to load resource/.test(m.text())) errs.push(nom + " : " + m.text()); });
    await p.goto(URL0 + "index.html");
    await p.waitForSelector("#login-email", { timeout: 20000 });
    await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go");
    await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" });
    await sleep(2500);
    let id = 0;
    for (const r of recus) {
      fake.t.device_reports.push({ id: ++id, device_id: DEV, machine_id: MID, raw: r[cle], role: "boitier", received_at: new Date(now - (N - r.i) * 10 * MIN).toISOString() });
      await p.evaluate(() => BA.Boitiers.refresh(true));
      for (let k = 0; k < 40; k++) { if (await p.evaluate(n => ((BA.Store.get().machines[0].g4 || {}).rid || 0) >= n, id)) break; await sleep(150); }
    }
    await sleep(800);
    const photo = await p.evaluate(() => {
      const s = BA.Store.get(), m = s.machines[0];
      const ev = s.events.filter(e => e.num === 1 && ["MACHINE_EVENT", "FAS_ERROR", "POWER_LOG", "DOOR_OPEN", "READ_FIRST", "COUNTERS_DOWN", "READ_BAD", "SEL_UNKNOWN", "STOCK_UNKNOWN"].includes(e.code))
        .map(e => [e.code, String(e.key || "").replace(/^b\d+$/, "b"), !!e.resolved, (e.data && e.data.count) || null, e.data && e.data.active != null ? e.data.active : null, e.level]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      const jours = Object.values(s.daily).map(d => d[1]).filter(Boolean).map(r => ({ s: r.s, r: Math.round((r.r || 0) * 100), sc: r.sc, rc: Math.round((r.rc || 0) * 100) }));
      return { ev, jours, tot: m.tot && { n: m.tot.n, v: m.tot.v, cn: m.tot.cn, cv: m.tot.cv }, door: !!m.door, temp: m.temp,
        stock: m.sels.map(x => [x.n, x.lots.reduce((a, l) => a + l.qty, 0)]), ventes: s.journal.filter(j => j.k === "sale").length, evm: m.evm || null, rid: (m.g4 || {}).rid };
    });
    return { p, fake, ctx, photo };
  }

  console.log("\n== 1. Monde A : relevés complets à chaque fois (comme le boîtier v1.6)");
  const A = await monde("complets", "complet");
  ok(`tous les relevés traités (${A.photo.rid}/${recus.length})`, A.photo.rid === recus.length, A.photo.rid);
  ok(`ventes comptées : ${A.photo.ventes}`, A.photo.ventes === 4, A.photo.ventes);

  console.log("\n== 2. Monde B : relevés du boîtier v1.7 (complet au début, puis allégés)");
  const B = await monde("alleges", "boitier");
  ok(`tous les relevés traités (${B.photo.rid}/${recus.length})`, B.photo.rid === recus.length, B.photo.rid);

  console.log("\n== 3. Les deux appli sont identiques");
  ok("mêmes ventes : total, carte, jour par jour, journal des ventes", JSON.stringify([A.photo.tot, A.photo.jours, A.photo.ventes]) === JSON.stringify([B.photo.tot, B.photo.jours, B.photo.ventes]), { A: [A.photo.tot, A.photo.jours], B: [B.photo.tot, B.photo.jours] });
  ok("même stock (pain le plus ancien vendu en premier)", JSON.stringify(A.photo.stock) === JSON.stringify(B.photo.stock), { A: A.photo.stock, B: B.photo.stock });
  ok(`mêmes alertes (${A.photo.ev.length}) : codes, nombres, actives / réglées, gravité`, JSON.stringify(A.photo.ev) === JSON.stringify(B.photo.ev), { A: A.photo.ev, B: B.photo.ev });
  ok("même état de la porte (fermée à la fin)", A.photo.door === B.photo.door && B.photo.door === false, [A.photo.door, B.photo.door]);
  // température : l'horloge de la machine est arrêtée (toutes les lignes à la même date). Avec le journal complet, l'appli prend la
  // 1re ligne (la plus ancienne : 5,2 °C) ; le boîtier v1.7 n'envoie que la plus récente : l'appli affiche enfin la bonne (6,3 °C)
  ok("température : la plus récente (6,3 °C) avec le boîtier v1.7 (avec le journal complet : 5,2 °C, la plus ancienne)", B.photo.temp === 6.3 && A.photo.temp === 5.2, [A.photo.temp, B.photo.temp]);
  const e45 = B.photo.ev.filter(e => e[0] === "FAS_ERROR" && /45\/54/.test(e[1]));
  ok("la panne 45/54 vue 2 fois (2 lectures) : UNE seule alerte, pas de doublon (« E45 » et « 45/54 » = la même panne)", e45.length === 1 && !e45[0][2], e45);
  ok("aucune vieille panne (E98, ECF_38) revenue « active » après les relevés complets du jour",
    !B.photo.ev.some(e => (e[0] === "MACHINE_EVENT" || e[0] === "FAS_ERROR") && /E98|98\/240|ECF_38|16\/38/.test(e[1]) && !e[2]), B.photo.ev);
  ok("mémoire des événements enregistrée dans la machine (evm, version 1)", B.photo.evm && B.photo.evm.v === 1 && Object.keys(B.photo.evm.n).length > 3, B.photo.evm);

  console.log("\n== 4. Technique → Journal → Voir : le relevé allégé est expliqué");
  await B.p.evaluate(() => BA.Shell.go("technique")); await sleep(800);
  const trad = await B.p.evaluate(() => BA.EvaTrad.ligne("MA5*BOITIER*PARTIEL"));
  ok("la ligne « MA5*BOITIER*PARTIEL » est traduite (relevé allégé)", /ALLÉGÉ/.test(trad), trad);
  ok("pas d'erreur dans la console", errs.length === 0, errs);
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTout est OK"); process.exit(ko ? 1 : 0);
})();
