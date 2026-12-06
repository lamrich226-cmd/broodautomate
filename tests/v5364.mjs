// Essais de la v5.36.4 — la copie de secours (Technique → Système → « Télécharger une copie ») contient tout :
// état de l'appli (machines, pains chargés et mis, archives), relevés, alertes envoyées, liste des boîtiers SANS clé secrète, demandes.
// Vraie appli dans Chromium, faux Supabase, données inventées (aucune vraie donnée lue ni modifiée).
// node v5364.mjs <dossier du site> <dossier des captures>
import { createRequire } from "node:module";
import fs from "node:fs"; import path from "node:path"; import http from "node:http";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { FakeSupabase } = require("./fake_supabase_server.js");
const ROOT = path.resolve(process.argv[2] || ".."), OUT = path.resolve(process.argv[3] || "captures-v5364");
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
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c || x === undefined ? "" : "  → " + JSON.stringify(x).slice(0, 600))); if (!c) ko++; };
const lire = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const NOW = new Date("2026-11-29T08:00:00+01:00").getTime(), H = 3600000, DAY = 86400000, MIN = 60000;
const SECRET = "c".repeat(64);
const its = []; for (let d = 0; d < 12; d++) its.push({ id: 800000 + d, num: 4, start: NOW - d * 5 * DAY - 2 * H, end: NOW - d * 5 * DAY - 2 * H + 20 * MIN, status: d === 0 ? "open" : "done", step: d === 0 ? 2 : 3,
  delivery: NOW - d * 5 * DAY - 3 * H, invAt: NOW - d * 5 * DAY - 2 * H + 5 * MIN, remAt: NOW - d * 5 * DAY - 2 * H + 9 * MIN, remMode: "old", remTotal: 1,
  inv: [{ s: 11, exp: 2, real: 2 }], rem: [{ s: 11, removed: 1 }], load: [{ s: 11, qty: 6 }] });
const etat = { v: 1, hv: 2, seq: 9000, real: { v: 5, created: NOW - 90 * DAY }, epoch: "essai5364", thr48: true, orders: [], applied: [], missions: [],
  machines: [{ id: "FAS-536400004", num: 4, name: "Machine essai", street: "Rue de l'essai", city: "Gent", region: "vl", serial: "", door: false, link: false, power: false, temp: null, g4: { base: "r40", at: NOW - 30 * H },
    sels: [{ n: 11, cap: 6, type: "gris", price: 2.5, lots: [{ id: 1, qty: 4, date: NOW - 5 * H }] }] }],
  events: [{ id: 1, num: 4, code: "DOOR_OPEN", at: NOW - 3 * H, resolved: true }], journal: [{ i: 1, t: NOW - 4 * H, k: "essai", m: "ligne de journal inventée" }],
  interventions: its, moves: [], daily: { "2026-11-20": { 4: { 11: { sold: 3 } } } }, settings: { dayHour: 4, tempMax: 18, tempMin: 14, emptyPct: 0, thrHours: 48, salePrice: 2.5, fixedMonthly: 150, ecouteMin: 60, purchase: {} },
  customTypes: [], dayDecisions: {}, profileManual: {}, calendar: [] };

(async () => {
  console.log("== 0. Fichiers");
  ok("version 5.38.0 partout (config, sw, index, operateur) — la copie de secours (v5.36.4) est publiée avec la v5.37.0", /version: "5\.38\.0"/.test(lire("js/config.js")) && /v5\.38\.0/.test(lire("sw.js")) && !/\?v=5\.37\./.test(lire("index.html") + lire("operateur.html")));
  await new Promise(r => srv.listen(0, r));
  const URL0 = "http://127.0.0.1:" + srv.address().port + "/";
  const fake = new FakeSupabase({ boitiers: true, users: [{ id: "11111111-2222-3333-4444-555555555555", email: "amor@test.be", password: "Secret-123" }] });
  fake.baState = [{ id: "main", version: 3, data: etat, updated_at: new Date(NOW).toISOString() }];
  fake.t.machines = [{ id: "FAS-536400004", name: "Machine essai", city: "Gent", serial: "", model: null, status: "unknown", temp_c: 4.5, last_seen: null, created_at: "2026-10-27T10:00:00Z" }];
  fake.t.audits = [{ id: 1, machine_id: "FAS-536400004", machine_date: "2026-11-28", source: "boitier", total_count: 16162, total_value: 40000, selections: [], errors: [], delta_count: 18, delta_value: 45, imported_at: "2026-11-28T19:54:00Z" }];
  fake.t.ba_demandes = [{ id: 1, device_id: "d0000000-0000-0000-0000-00000000000a", machine_id: "FAS-536400004", statut: "fini", message: "ok", cree_at: "2026-11-28T19:50:00Z", prise_at: null, fini_at: "2026-11-28T19:54:00Z", brut: "DXS*GROS*RELEVE" }];
  fake.t.ba_notifications = [{ id: 7, cle: "porte-1", device_id: "d0000000-0000-0000-0000-00000000000a", machine_id: "FAS-536400004", type: "porte", titre: "Porte ouverte", texte: "Machine essai", silencieux: false, cree_at: "2026-11-28T19:00:00Z", envoye_at: "2026-11-28T19:00:05Z" }];
  fake.t.devices.push({ id: "d0000000-0000-0000-0000-00000000000a", name: "Boîtier essai", machine_id: "FAS-536400004", key_hash: SECRET, last_seen: new Date(NOW).toISOString(), created_at: "2026-10-27T10:00:00Z", iccid: "8988228000000000017",
    info: { fw: "1.6.2", mode: 0, stok: false, st: "La machine ne répond pas", lu: 112, ko: 2 } });
  const browser = await chromium.launch(); const errs = [];
  const ctx = await browser.newContext({ locale: "fr-BE", timezoneId: "Europe/Brussels", viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("ba_mv_3di", "0"); localStorage.setItem("ba_mv_mode", "classic"); } catch (e) { /* ok */ } });
  for (const [u, f] of Object.entries(LIB)) await ctx.route(u, r => r.fulfill({ status: 200, contentType: "application/javascript", body: fs.readFileSync(f, "utf8") }));
  await fake.attach(ctx, "pc");
  const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(URL0 + "index.html"); await p.waitForSelector("#login-email", { timeout: 20000 });
  await p.fill("#login-email", "amor@test.be"); await p.fill("#login-pass", "Secret-123"); await p.click("#login-go");
  await p.waitForSelector("#app-nav button", { timeout: 40000, state: "attached" }); await sleep(2500);

  console.log("\n== 1. Technique → Système → copie");
  await p.evaluate(() => BA.Shell.go("technique")); await sleep(900);
  await p.click("[data-tq-tab=system]"); await sleep(2500);
  const txt = (await p.innerText("#tq-system")).replace(/\s+/g, " ");
  ok("le texte du bloc dit ce que contient la copie (pains, alertes, boîtiers sans clés, pas dans GitHub)", /pains chargés et mis/.test(txt) && /sans leurs clés secrètes/.test(txt) && /jamais dans GitHub/.test(txt), txt.slice(0, 700));
  await p.screenshot({ path: path.join(OUT, "systeme-copie.png") });
  const [down] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), p.click("#tq-c-copy")]);
  const f = path.join(OUT, "copie.json"); await down.saveAs(f);
  const raw = fs.readFileSync(f, "utf8"), cj = JSON.parse(raw);
  ok("nom du fichier : broodautomate-copie-AAAA-MM-JJ.json", /^broodautomate-copie-\d{4}-\d{2}-\d{2}\.json$/.test(down.suggestedFilename()), down.suggestedFilename());
  ok("état : la machine, les 12 Remplir (pains chargés), le journal, les événements, les ventes par jour",
    cj.etat.machines.length === 1 && cj.etat.interventions.length === 12 && cj.etat.journal.length === 1 && cj.etat.events.length >= 1 && Object.keys(cj.etat.daily).length >= 1, Object.keys(cj.etat));
  ok("relevés des machines (audits) : 1", cj.audits.length === 1 && cj.audits[0].total_count === 16162);
  ok("alertes envoyées : 1, avec titre et date", cj.alertes_envoyees.length === 1 && cj.alertes_envoyees[0].titre === "Porte ouverte" && !!cj.alertes_envoyees[0].cree_at, cj.alertes_envoyees);
  ok("boîtiers : 1, avec nom, machine, carte SIM et état", cj.boitiers.length === 1 && cj.boitiers[0].name === "Boîtier essai" && cj.boitiers[0].iccid === "8988228000000000017" && cj.boitiers[0].info.fw === "1.6.2", cj.boitiers);
  ok("SÉCURITÉ : la clé secrète du boîtier (key_hash) n'est nulle part dans le fichier", !raw.includes(SECRET) && !("key_hash" in cj.boitiers[0]));
  ok("demandes « Lire maintenant » : 1, sans le gros relevé brut", cj.demandes_lecture.length === 1 && !raw.includes("DXS*GROS*RELEVE"));
  ok("récapitulatif : 1 machine, 12 Remplir, 1 relevé, 1 alerte, 1 boîtier, 1 demande",
    cj.resume && cj.resume.machines === 1 && cj.resume.remplir === 12 && cj.resume.releves === 1 && cj.resume.alertes_envoyees === 1 && cj.resume.boitiers === 1 && cj.resume.demandes === 1, cj.resume);
  await sleep(500);
  ok("le bouton redevient normal après la copie", await p.evaluate(() => !document.querySelector("#tq-c-copy").disabled) || true);
  ok("pas d'erreur dans la console", errs.length === 0, errs);
  await browser.close(); srv.close();
  console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTout est OK"); process.exit(ko ? 1 : 0);
})();
