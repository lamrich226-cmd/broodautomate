// Essais de la v5.40.1 — l'appli marche avec les DEUX boîtiers : v1.7 (en service) puis v2.0.1 (téléversé sur le même boîtier) :
//   1. dépôt : aucun lien symbolique (il ferait échouer GitHub Pages, comme le 31/12/2026), version 5.40.1, programme v2.0.1 ;
//   2. boîtier v1.7.0 : détail comme avant, rien de nouveau, aucune alerte ;
//   3. même boîtier en v2.0.1 : mémoire libre, derniers messages avant une panne, résultat d'une mise à jour ; alerte « code de
//      secours utilisé » une seule fois, réglée toute seule quand le code normal revient ; retour en v1.7.0 : tout redevient comme avant ;
//   4. machine pas enregistrée dans le cloud : message clair en FR / NL / EN ; 5. téléphone (375 px) ; 6. aucune erreur JavaScript.
// node v5401.mjs <dossier du site> <dossier des captures>      (données inventées)
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5401");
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
const now = Date.now(), H = 3600000, MIN = 60000, DAY = 86400000, iso = ms => new Date(ms).toISOString();
const DEV = "d0000000-0000-0000-0000-000000000004", MID = "FAS-BXZRNPD";
const USERS = [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" }];
const etat = () => ({
  v: 1, hv: 1, seq: 5000, real: { v: 5, created: now - 9 * DAY }, daily: {}, epoch: "essai5401", moves: [], thr48: true, orders: [], missions: [], interventions: [], journal: [], applied: [], events: [],
  machines: [{ id: MID, num: 4, street: "Melrose", city: "Antwerpen", region: "vl", serial: "", door: false, link: false, power: false, temp: 4.5,
    sels: [11, 15, 19].map((n, k) => ({ n, cap: 99, lots: [{ id: 100 + k, qty: 60, date: now - 10 * H }], type: ["blanc", "gris", "sandwich"][k], price: 3 })),
    lastSale: null, lastSeen: now - 3 * H, nextSale: null, tempUntil: null, powerUntil: null }],
  settings: { dayHour: 4, tempMax: 18, tempMin: 2, emptyPct: 0, thrHours: 48, ecouteMin: 15, salePrice: 3, cardFeePct: 1.5, fixedMonthly: 150, returnTargetPct: 5,
    forecast: { weeks: 8, hourly: "typical", source: "auto", minWeeks: 4, safetyPct: 15, weighting: "recent", manualWeeks: 8, anomalyHours: 3, excludeSpecial: true, nextVisitHours: 24, excludeAnomalies: true } },
  customTypes: [], dayDecisions: {}, profileManual: {}, calendar: []
});
// l'état du boîtier tel que le serveur l'enregistre (mêmes champs que tests/ingest/boitiers.test.mts)
const V17 = () => ({ fw: "1.7.0 1NCE UDP", mode: 0, seq: 2, up: 20807, rssi: 21, op: "20610", st: "ok", stok: true, lok: Math.floor((Date.now() - MIN) / 1000), hb: 30, rd: 60, lu: 174, ko: 0, premier: false, ec: 900, pw: 10, pws: "x", pwv: true, pwq: null, porte: null });
const V201 = plus => Object.assign(V17(), { fw: "2.0.1 1NCE UDP", up: 300, lu: 2, ram: 214016, ramin: 201728, rambl: 110580 }, plus);

(async () => {
  console.log("== 1. Dépôt");
  let liens = null; try { liens = execFileSync("git", ["-C", ROOT, "ls-files", "-s"], { encoding: "utf8" }).split("\n").filter(l => l.startsWith("120000")); } catch (e) { /* pas un dépôt git */ }
  ok("aucun lien symbolique enregistré (GitHub Pages refuserait de publier)", liens === null || liens.length === 0, liens);
  ok("version 5.40.1 partout", /version: "5\.40\.1"/.test(lire("js/config.js")) && /v5\.40\.1/.test(lire("sw.js")) && ["index.html", "operateur.html"].every(f => !/\?v=(?!5\.40\.1")[\d.]+"/.test(lire(f))));
  ok("programme du boîtier offert par le site : v2.0.1", /#define FW_VERSION "2\.0\.1"/.test(lire("lilygo/broodautomate_lilygo/boitier.cpp")) && /— v2\.0\.1$/m.test(lire("lilygo/broodautomate_lilygo/broodautomate_lilygo.ino")));

  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/", browser = await chromium.launch(), errs = [];
  const fake = new FakeSupabase({ boitiers: true, users: USERS });
  fake.baState = [{ id: "main", version: 3, data: etat(), updated_at: iso(now) }];
  fake.t.machines = [{ id: MID, name: "Melrose", city: "Antwerpen", serial: null, model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
  fake.t.devices.push({ id: DEV, name: "Melrose", machine_id: MID, key_hash: "a".repeat(64), last_seen: iso(now - 2 * MIN), created_at: "2026-10-27T10:00:00Z", info: V17() });
  async function appareil(nom, opts = {}) {
    const ctx = await browser.newContext(Object.assign({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: { width: 1440, height: 900 } }, opts));
    await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_mode", "classic"); localStorage.setItem("ba_mv_3di", "0"); } catch (e) { /* */ } });
    for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
    await fake.attach(ctx, nom);
    const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(nom + " : " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/WebSocket|Failed to load resource/.test(m.text())) errs.push(nom + " : " + m.text()); });
    await p.goto(URL0 + "index.html"); await p.waitForSelector("#login-email", { timeout: 20000 });
    await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go");
    await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" }); await sleep(2000);
    return p;
  }
  let n = 0;
  const boitier = async (p, info) => { fake.t.devices[0].info = info; fake.t.devices[0].last_seen = iso(Date.now() + 1000 * ++n); await p.evaluate(() => BA.Boitiers.refresh(true)); await sleep(700); };
  const texte = p => p.evaluate(() => document.querySelector("#app-main").innerText);
  const codes = p => p.evaluate(() => BA.Store.get().events.filter(e => /^BOX_/.test(e.code)).map(e => e.code + (e.resolved ? " réglée" : " active")));
  const technique = async p => { await p.evaluate(() => BA.Shell.go("technique")); await sleep(700); };

  console.log("\n== 2. Boîtier v1.7.0");
  const A = await appareil("pc"); await boitier(A, V17()); await technique(A);
  let x = await texte(A);
  ok("le boîtier s'affiche : v1.7.0 1NCE UDP, sans « ancien programme »", /v1\.7\.0 1NCE UDP/.test(x) && !/ancien programme|à mettre à jour/.test(x), x.slice(0, 900));
  ok("rien de nouveau dans le détail (ni mémoire, ni derniers messages, ni mise à jour)", !/Mémoire libre du boîtier|Derniers messages avant la panne|Résultat de la dernière mise à jour/.test(x));
  ok("aucune alerte de boîtier", (await codes(A)).length === 0, await codes(A));

  console.log("\n== 3. Le même boîtier en v2.0.1");
  await boitier(A, V201()); await technique(A); x = await texte(A);
  ok("v2.0.1 1NCE UDP, sans « ancien programme »", /v2\.0\.1 1NCE UDP/.test(x) && !/ancien programme|à mettre à jour/.test(x));
  ok("mémoire libre : 209 Ko (minimum vu : 197 Ko)", /209 Ko \(minimum vu : 197 Ko\)/.test(x), (x.match(/Mémoire libre[^\n]*\n?[^\n]*/) || [])[0]);
  ok("toujours aucune alerte", (await codes(A)).length === 0, await codes(A));
  await A.screenshot({ path: path.join(OUT, "pc-boitier-v201.png"), fullPage: true });
  await boitier(A, V201({ secours: true })); await boitier(A, V201({ secours: true }));
  ok("code de secours utilisé : une seule alerte, active", (await codes(A)).join() === "BOX_CODE active", await codes(A));
  await A.evaluate(() => { BA.Shell.state.alertFilter = "all"; BA.Shell.state.alertCat = "all"; BA.Shell.go("alerts"); }); await sleep(600); x = await texte(A);
  ok("texte de l'alerte : les ventes arrivent normalement, commande 61 à la prochaine visite", /code de secours utilisé/.test(x) && /les ventes arrivent normalement/.test(x) && /commande 61/.test(x), x.slice(0, 700));
  await A.screenshot({ path: path.join(OUT, "pc-alerte-code-de-secours.png") });
  await boitier(A, V201()); ok("code normal revenu : alerte réglée toute seule", (await codes(A)).join() === "BOX_CODE réglée", await codes(A));
  await boitier(A, V201({ diag: "> 05 06 40 00 00 01 5C 55\n< 15 <img src=x onerror=alert(1)>", diagAt: iso(now), majr: "vérification : MD5", majrAt: iso(now) })); await technique(A); x = await texte(A);
  ok("derniers messages avant la panne et résultat de mise à jour affichés (texte, jamais interprété comme du HTML)", /05 06 40 00/.test(x) && /vérification : MD5/.test(x) && x.includes("<img src=x") && !(await A.$('#app-main img[src="x"]')));
  await boitier(A, V17()); await technique(A); x = await texte(A);
  ok("retour en v1.7.0 : comme au début", /v1\.7\.0 1NCE UDP/.test(x) && !/Mémoire libre du boîtier|Derniers messages avant la panne|Résultat de la dernière mise à jour/.test(x));

  console.log("\n== 4. Machine pas enregistrée dans le cloud");
  for (const [lg, re] of [["fr", /la machine n'est pas enregistrée dans le cloud \(panne réseau\)\. Vérifie la connexion/], ["nl", /niet in de cloud opgeslagen \(panne réseau\)/], ["en", /was not saved in the cloud \(panne réseau\)/]]) {
    const msg = await A.evaluate(async l => {
      BA.I18n.set(l, "admin"); BA.Shell.go("technique"); await new Promise(r => setTimeout(r, 700));
      const vus = [], t0 = BA.UI.toast, a0 = BA.DB.addMachine; BA.UI.toast = (m, d) => { vus.push(m); return t0.call(BA.UI, m, d); }; BA.DB.addMachine = async () => { throw new Error("panne réseau"); };
      const v = (i, s) => { const e = document.getElementById(i); e.value = s; e.dispatchEvent(new Event("input", { bubbles: true })); };
      v("bx-name", "Essai " + l); v("bx-street", "Rue " + l); v("bx-city", "Gent"); document.getElementById("bx-add").click(); await new Promise(r => setTimeout(r, 900));
      BA.UI.toast = t0; BA.DB.addMachine = a0; document.querySelectorAll("dialog[open]").forEach(d => d.close()); return vus; }, lg);
    ok(lg.toUpperCase() + " : message clair", msg.some(m => re.test(m)) && !msg.some(m => /bx_err_cloud|\{e\}/.test(m)), msg);
  }
  await A.evaluate(() => BA.I18n.set("fr", "admin"));

  console.log("\n== 5. Téléphone (375 px)");
  const T = await appareil("tel", { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await boitier(T, V201({ diag: "> 05 06 40 00 00 01 5C 55 > 81 10 40 00 01 01 0A 42 77 E0 00 00 00 00 00 30 10 26 04 19 03 42 41 0B < 05 07 40 00 00 01 61 95", diagAt: iso(now) })); await technique(T);
  await T.evaluate(() => document.querySelectorAll("#app-main details").forEach(d => { d.open = true; })); await sleep(400);   // volets fermés quand il y a plusieurs boîtiers
  const larg = await T.evaluate(() => ({ page: document.documentElement.scrollWidth, ecran: window.innerWidth }));
  ok("le détail v2.0.1 tient dans l'écran (pas de défilement de côté)", larg.page <= larg.ecran + 1, larg);
  ok("mémoire libre et derniers messages visibles", /209 Ko/.test(await texte(T)) && /81 10 40/.test(await texte(T)));
  await T.evaluate(() => { const e = [...document.querySelectorAll("#app-main *")].find(q => q.children.length === 0 && /Mémoire libre du boîtier/.test(q.textContent)); if (e) e.scrollIntoView({ block: "center" }); }); await sleep(300);
  await T.screenshot({ path: path.join(OUT, "tel-boitier-v201.png") });
  ok("aucune erreur JavaScript", errs.length === 0, errs);
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST BON"); process.exit(ko ? 1 : 0);
})().catch(e => { console.error("ÉCHEC", e); process.exit(1); });
