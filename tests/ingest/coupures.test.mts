// v5.39 : coupures de courant dans la fonction « ingest » (table ba_coupures) — logique pure + de bout en bout (faux Supabase)
// Les cas viennent du vrai boîtier de la machine #4 (05/12 → 10/12/2026) : horloge de la machine arrêtée (toutes les coupures
// datées 04/12 13:11), journal allégé du boîtier v1.7 (« MA5*BOITIER*PARTIEL »), redémarrage du boîtier (« premier », « up »).
// node --experimental-strip-types --no-warnings tests/ingest/coupures.test.mts
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const ICI = path.dirname(new URL(import.meta.url).pathname);
const SRC = fs.readFileSync(path.join(ICI, "../../supabase/functions/ingest/index.ts"), "utf8");
let ko = 0; const ok = (n: string, c: boolean, x?: unknown) => { console.log((c ? "  OK   " : "  ÉCHEC ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };

// ---------- 1. Logique pure ----------
console.log("== Logique pure");
{
  const a = SRC.indexOf("// ==== DÉBUT LOGIQUE PURE"), b = SRC.indexOf("// ==== FIN LOGIQUE PURE");
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ba-cut-")), "pur.ts");
  fs.writeFileSync(tmp, SRC.slice(a, b) + "\nexport { lirePow, powNouvelle, powApres, dureeTexte, texteCoupure, POW_MAX };\n");
  const { lirePow, powNouvelle, powApres, dureeTexte, texteCoupure, POW_MAX } = await import(tmp);
  const R = (pairs: number, partiel = true, entete = true) => [entete ? "DXS*FAS000000001*VA*V1/6*1" : "DXS*X", "ID1*FAS000000001* FASTER     *0089* *+120*", "VA1*4928320*16609*4928320*16609*0**0",
    ...Array.from({ length: pairs }, () => ["MA5*POW OFF*261204*1311", "MA5*POW ON*261204*1311"]).flat(), "MA5*TEMPER*261204*1311*+149", ...(partiel ? ["MA5*BOITIER*PARTIEL"] : []), "DXE*1*1"].join("\r\n") + "\r\n";
  const J = (pairs: number) => ({ n: pairs, sig: lirePow(R(pairs), "boitier").sig });
  let p = lirePow(R(6), "boitier");
  ok("relevé allégé avec 6 coupures : lu", p.releve && p.partiel && p.lignes && p.n === 6 && p.sig.length > 0, p);
  ok("envoi de la machine (porte) : pas un relevé", !lirePow("DXS*FAS*VA*V1/6*1\r\nEA1*EGS*261204*1311\r\nDXE*1*1\r\n", "machine").releve);
  ok("signal de vie (pas de relevé)", !lirePow("", undefined).releve);
  ok("relevé de la machine (role machine) avec compteurs : pas compté", !lirePow(R(3), "machine").releve);
  ok("empreinte : même journal = même empreinte ; une coupure de plus = autre empreinte", lirePow(R(6), "boitier").sig === lirePow(R(6, false), "boitier").sig && lirePow(R(6), "boitier").sig !== lirePow(R(7), "boitier").sig);
  ok("allégé AVEC lignes (5 → 6) = nouvelle coupure", powNouvelle(lirePow(R(6), "boitier"), J(5)) === true);
  ok("allégé avec les MÊMES lignes qu'avant (relevé renvoyé) = rien de nouveau", powNouvelle(lirePow(R(6), "boitier"), J(6)) === false);
  ok("allégé avec lignes, journal d'avant inconnu = impossible à dire (rien à quoi comparer)", powNouvelle(lirePow(R(6), "boitier"), { n: null, sig: null }) === null);
  ok("allégé SANS lignes = pas de nouvelle coupure", powNouvelle(lirePow(R(0), "boitier"), J(5)) === false);
  ok("allégé sans lignes, journal plein (10) = impossible à dire", powNouvelle(lirePow(R(0), "boitier"), J(POW_MAX)) === null);
  ok("complet : 4 après 3 = nouvelle", powNouvelle(lirePow(R(4, false), "boitier"), J(3)) === true);
  ok("complet : 4 après 4 = rien", powNouvelle(lirePow(R(4, false), "boitier"), J(4)) === false);
  ok("complet : 10 après 10 = impossible à dire (journal plein)", powNouvelle(lirePow(R(10, false), "boitier"), J(10)) === null);
  ok("complet : 1 après 10 (journal effacé) = impossible à dire", powNouvelle(lirePow(R(1, false), "boitier"), J(10)) === null);
  ok("complet sans journal connu = impossible à dire", powNouvelle(lirePow(R(4, false), "boitier"), { n: null, sig: null }) === null);
  const a1 = powApres(lirePow(R(6), "boitier"), J(5)), a2 = powApres(lirePow(R(0), "boitier"), J(5)), a3 = powApres(lirePow(R(0, false), "boitier"), J(5)), a4 = powApres(lirePow("", undefined), J(5));
  ok("journal retenu : allégé avec lignes → nouveau ; sans lignes → celui d'avant ; complet → le sien (même vide) ; signal de vie → celui d'avant",
    a1.n === 6 && a1.sig === J(6).sig && a2.n === 5 && a2.sig === J(5).sig && a3.n === 0 && a3.sig === "" && a4.n === 5, [a1, a2, a3, a4]);
  ok("durées", dureeTexte(0) === "moins d'1 min" && dureeTexte(120000) === "2 min" && dureeTexte(94 * 60000) === "1 h 34" && dureeTexte(3600000) === "1 h 00",
    [dureeTexte(0), dureeTexte(120000), dureeTexte(94 * 60000), dureeTexte(3600000)]);
  // le 10/12 : dernier signe de vie 11:01:00, boîtier redémarré à 12:35:15 (heure belge), la machine a noté la coupure
  const t1 = texteCoupure({ depuis: "2026-12-10T10:01:00.214Z", retour: "2026-12-10T11:35:15.950Z", boitier: true, machine: true });
  ok("texte : boîtier et machine (10/12)", t1 === "Boîtier et machine sans courant : dernier signe de vie 10/12 11:01, courant revenu à 12:35 (1 h 34 au plus).", t1);
  // le 09/12 au soir : porte ouverte 22:54:21, relevé avec la coupure 22:56:12, boîtier resté allumé
  const t2 = texteCoupure({ depuis: "2026-12-09T21:54:21.949Z", retour: "2026-12-09T21:56:12.277Z", boitier: false, machine: true });
  ok("texte : machine seule (09/12 au soir)", t2 === "Machine coupée entre 09/12 22:54 et 22:56 (2 min au plus). Le boîtier est resté allumé.", t2);
  const t3 = texteCoupure({ depuis: "2026-12-05T22:38:03Z", retour: "2026-12-05T23:40:21Z", boitier: true, machine: null });
  ok("texte : coupure probable, passage de minuit (date répétée)", t3 === "Le boîtier a redémarré (coupure de courant probable) : dernier signe de vie 05/12 23:38, redémarrage à 06/12 00:40 (1 h 02 au plus).", t3);
  const t4 = texteCoupure({ depuis: null, retour: "2026-12-10T11:35:15Z", boitier: true, machine: null });
  ok("texte : sans dernier signe de vie", t4 === "Le boîtier a redémarré le 10/12 à 12:35 (coupure de courant probable).", t4);
  const t5 = texteCoupure({ depuis: "2026-07-01T10:00:00Z", retour: "2026-07-01T10:20:00Z", boitier: true, machine: true });
  ok("texte : heure d'été (UTC+2)", /dernier signe de vie 01\/07 12:00, courant revenu à 12:20 \(20 min au plus\)/.test(t5), t5);
}

// ---------- 2. De bout en bout (faux Supabase) ----------
console.log("== De bout en bout");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ba-cut2-")), "ingest.ts");
fs.writeFileSync(tmp, SRC.replace('import { createClient } from "jsr:@supabase/supabase-js@2";', 'import { createClient } from "' + path.join(ICI, "faux-supabase.ts") + '";'));
let handler: any; const env: Record<string, string> = {};
(globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: any) => { handler = h; } };
(globalThis as any).fetch = async () => new Response("{}");
const erreurs: string[] = []; const ce = console.error; console.error = (...a: unknown[]) => { const m = a.map(String).join(" "); if (!/ventes\.ts/.test(m)) erreurs.push(m); };
const { DB } = await import(path.join(ICI, "faux-supabase.ts"));
await import(tmp);
DB.ba_coupures = [];
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const KEY = "cle-secrete-du-boitier-melrose", KEY2 = "cle-secrete-du-boitier-numero2";
const MIN = 60000, iso = (ms: number) => new Date(ms).toISOString();
DB.devices.push({ id: "dev4", name: "Melrose", machine_id: "FAS-BXZRNPD", key_hash: sha(KEY), last_seen: iso(Date.now() - 95 * MIN), info: { porte: { ouverte: false, depuis: "2026-12-10T06:23:38.794Z", alerte: false } } });
const dev = () => DB.devices.find((d: any) => d.id === "dev4");
const post = async (b: any) => { const r = await handler(new Request("https://x/ingest", { method: "POST", body: JSON.stringify(b) })); return { s: r.status, j: await r.json() }; };
const RAW = (pairs: number, partiel = true) => ["DXS*FAS000000001*VA*V1/6*1", "ST*001*0001", "ID1*FAS000000001* FASTER     *0089* *+120*", "ID5*261204*1311",
  "VA1*4928320*16609*4928320*16609*0**0", "PA1*11*300*1100*0**1**0*99", "PA2*1005*300120*1005",
  ...Array.from({ length: pairs }, () => ["MA5*POW OFF*261204*1311", "MA5*POW ON*261204*1311"]).flat(), "MA5*TEMPER*261204*1311*+149",
  ...(partiel ? ["MA5*BOITIER*PARTIEL"] : []), "G85*5A5A", "SE*20*001*0001", "DXE*1*1"].join("\r\n") + "\r\n";
const coupuresNotif = () => DB.ba_notifications.filter((n: any) => n.type === "coupure");
const proche = (a: string, b: number, ms = 5000) => Math.abs(Date.parse(a) - b) < ms;

// (0) juste après la mise à jour : le boîtier ne connaît pas encore le journal, aucun relevé gardé ; relevé allégé avec 5 coupures
//     → rien à quoi comparer : PAS de coupure inventée ; le journal (5) est retenu
let r0 = await post({ k: KEY, premier: false, up: 3000, seq: 7, raw: RAW(5), role: "boitier" });
ok("0. 1er relevé avec des lignes de coupures, sans rien à quoi comparer : aucune coupure, journal retenu (5)", r0.j.ok && DB.ba_coupures.length === 0 && dev().info.pw === 5 && typeof dev().info.pws === "string" && dev().info.pws.length > 0 && dev().info.pwq === null, dev().info);
dev().last_seen = iso(Date.now() - 95 * MIN);
// (1) le 10/12 : boîtier redémarré (up 79 s), premier message = relevé allégé avec 6 coupures (5 avant)
let avant = dev().last_seen;
let r = await post({ k: KEY, premier: true, up: 79, seq: 1, raw: RAW(6), role: "boitier", fw: "1.7.0 1NCE UDP" });
let c = DB.ba_coupures[0];
ok("1. relevé accepté", r.s === 200 && r.j.ok === true, r);
ok("1. une coupure : depuis = dernier message d'avant, retour = démarrage du boîtier (− 79 s)", DB.ba_coupures.length === 1 && c.depuis === avant && proche(c.retour, Date.now() - 79000), c);
ok("1. boîtier ET machine (journal 5 → 6), vérifiée, total 6, précise", c.boitier === true && c.machine === true && c.verifie === true && c.total === 6 && c.precis === true, c);
ok("1. une notification « coupure », pas silencieuse, avec la durée au plus", coupuresNotif().length === 1 && !coupuresNotif()[0].silencieux
  && /^Melrose : coupure de courant$/.test(coupuresNotif()[0].titre) && /^Boîtier et machine sans courant : dernier signe de vie \d\d\/\d\d \d\d:\d\d, courant revenu à (\d\d\/\d\d )?\d\d:\d\d \(1 h 3[34] au plus\)\.$/.test(coupuresNotif()[0].texte), coupuresNotif());
ok("1. le boîtier garde le total du journal (pw 6) et le reste de son état (porte)", dev().info.pw === 6 && dev().info.porte && dev().info.porte.depuis === "2026-12-10T06:23:38.794Z", dev().info);
ok("1. le relevé est bien gardé", DB.device_reports.length === 2 && DB.device_reports[1].raw.includes("MA5*POW OFF"));
// (2) le même message renvoyé (réponse perdue) 2 s plus tard : rien de plus
r = await post({ k: KEY, premier: true, up: 81, seq: 2, raw: RAW(6), role: "boitier" });
ok("2. message du même démarrage renvoyé : pas de 2e coupure ni de 2e notification", r.j.ok && DB.ba_coupures.length === 1 && coupuresNotif().length === 1, DB.ba_coupures);
// (2b) un AUTRE démarrage 30 s plus tard (nouveau plantage) : bien une 2e ligne — retirée ensuite pour la suite
dev().last_seen = iso(Date.now() - 1 * MIN);
await post({ k: KEY, premier: true, up: 49, seq: 1 });
ok("2b. autre démarrage 30 s après le premier : 2e redémarrage noté", DB.ba_coupures.length === 2 && proche(DB.ba_coupures[1].retour, Date.now() - 49000), DB.ba_coupures.map((x: any) => x.retour));
DB.ba_coupures.pop();
// (3) signal de vie ordinaire : rien
r = await post({ k: KEY, premier: false, up: 1879, seq: 3 });
ok("3. signal de vie : rien de nouveau, total gardé", r.j.ok && DB.ba_coupures.length === 1 && dev().info.pw === 6, dev().info);
// (4) le 10/12 à 10:55 : boîtier redémarré SEUL (signal de vie d'abord, puis relevé sans coupure nouvelle)
dev().last_seen = iso(Date.now() - 3 * MIN);
avant = dev().last_seen;
await post({ k: KEY, premier: true, up: 300, seq: 1 });
c = DB.ba_coupures[1];
ok("4. redémarrage noté, en attente du relevé (machine pas encore vérifiée), sans notification", DB.ba_coupures.length === 2 && c.verifie === false && c.machine === null && c.boitier === true && c.depuis === avant && coupuresNotif().length === 1, c);
await post({ k: KEY, premier: false, up: 301, seq: 2, raw: RAW(0), role: "boitier" });
ok("4. relevé sans coupure : boîtier seul (machine = non), vérifié, AUCUNE notification", c.verifie === true && c.machine === false && c.total === null && coupuresNotif().length === 1, c);
// (5) redémarrage : signal de vie, puis relevé avec une coupure de plus (7)
dev().last_seen = iso(Date.now() - 40 * MIN);
await post({ k: KEY, premier: true, up: 160, seq: 1 });   // démarrage 160 s avant (les autres : 79 s, 300 s, 600 s, 900 s : jamais à moins de 20 s)
ok("5. redémarrage en attente", DB.ba_coupures.length === 3 && DB.ba_coupures[2].verifie === false && coupuresNotif().length === 1);
await post({ k: KEY, premier: false, up: 170, seq: 2, raw: RAW(7), role: "boitier" });
c = DB.ba_coupures[2];
ok("5. relevé suivant avec la coupure : machine = oui, total 7, une seule notification", c.verifie === true && c.machine === true && c.total === 7 && coupuresNotif().length === 2, c);
ok("5. notification « boîtier et machine » (37 min au plus : dernier signe 40 min avant, démarrage 160 s avant)", /Boîtier et machine sans courant .*\((36|37|38) min au plus\)/.test(coupuresNotif()[1].texte), coupuresNotif()[1]);
// (6) le soir : porte ouverte (envoi de la machine), puis relevé avec une coupure de plus, boîtier PAS redémarré
await post({ k: KEY, role: "machine", raw: "DXS*FAS000000001*VA*V1/6*1\r\nEA1*EGS*261204*1311\r\nDXE*1*1\r\n" });
ok("6. envoi de la machine (porte) : pas de coupure", DB.ba_coupures.length === 3);
avant = dev().last_seen;
await post({ k: KEY, premier: false, up: 4000, seq: 9, raw: RAW(8), role: "boitier" });
c = DB.ba_coupures[3];
ok("6. coupure de la machine seule : depuis = message d'avant (la porte), retour = ce relevé", DB.ba_coupures.length === 4 && c.boitier === false && c.machine === true && c.depuis === avant && proche(c.retour, Date.now()) && c.total === 8, c);
ok("6. notification « machine coupée, boîtier resté allumé »", coupuresNotif().length === 3 && /^Machine coupée entre \d\d\/\d\d \d\d:\d\d et (\d\d\/\d\d )?\d\d:\d\d \(moins d'1 min au plus\)\. Le boîtier est resté allumé\.$/.test(coupuresNotif()[2].texte), coupuresNotif()[2]);
await post({ k: KEY, premier: false, up: 4100, seq: 10, raw: RAW(8), role: "boitier" });
await post({ k: KEY, premier: false, up: 4200, seq: 11, raw: RAW(0), role: "boitier" });
ok("6. le même relevé renvoyé (réponse perdue), puis un allégé sans coupure : rien de plus", DB.ba_coupures.length === 4 && coupuresNotif().length === 3 && dev().info.pw === 8, dev().info);
// (7) journal plein (10) : redémarrage puis relevé sans lignes → « coupure probable »
dev().info.pw = 10; dev().last_seen = iso(Date.now() - 20 * MIN);
await post({ k: KEY, premier: true, up: 600, seq: 1, raw: RAW(0), role: "boitier" });
c = DB.ba_coupures[4];
ok("7. journal plein : machine = impossible à dire (null), vérifiée, notifiée « probable »", c.machine === null && c.verifie === true && coupuresNotif().length === 4 && /^Le boîtier a redémarré \(coupure de courant probable\)/.test(coupuresNotif()[3].texte), [c, coupuresNotif()[3]]);
// (8) relevés complets : 4 après 3 = coupure de la machine ; puis 4 = rien
dev().info.pw = 3;
await post({ k: KEY, premier: false, up: 5000, seq: 20, raw: RAW(4, false), role: "boitier" });
ok("8. relevé complet 3 → 4 : coupure de la machine seule", DB.ba_coupures.length === 6 && DB.ba_coupures[5].boitier === false && DB.ba_coupures[5].total === 4 && dev().info.pw === 4, DB.ba_coupures[5]);
await post({ k: KEY, premier: false, up: 5100, seq: 21, raw: RAW(4, false), role: "boitier" });
ok("8. relevé complet 4 → 4 : rien", DB.ba_coupures.length === 6);
// (9) veille : redémarrage toujours sans relevé après 30 min (machine pas lue) → « probable », notifiée une fois
DB.ba_coupures.push({ id: 9001, device_id: "dev4", machine_id: "FAS-BXZRNPD", depuis: iso(Date.now() - 80 * MIN), retour: iso(Date.now() - 41 * MIN), vu_at: iso(Date.now() - 40 * MIN), boitier: true, machine: null, verifie: false, total: null, precis: true });
const n9 = coupuresNotif().length;
r = await post({ veille: 1 });
const c9 = DB.ba_coupures.find((x: any) => x.id === 9001);
ok("9. veille : vérifiée (machine inconnue) et notifiée « coupure probable »", r.j.ok && c9.verifie === true && c9.machine === null && coupuresNotif().length === n9 + 1 && /probable/.test(coupuresNotif()[n9].texte), [c9, coupuresNotif()[n9]]);
await post({ veille: 1 });
ok("9. veille suivante : pas de 2e notification", coupuresNotif().length === n9 + 1);
// (10) un relevé arrivé plus de 30 min après un redémarrage n'est plus rattaché à lui
DB.ba_coupures.push({ id: 9002, device_id: "dev4", machine_id: "FAS-BXZRNPD", depuis: iso(Date.now() - 60 * MIN), retour: iso(Date.now() - 31 * MIN), vu_at: iso(Date.now() - 31 * MIN), boitier: true, machine: null, verifie: false, total: null, precis: true });
dev().info.pw = 4;
await post({ k: KEY, premier: false, up: 9000, seq: 30, raw: RAW(0), role: "boitier" });
ok("10. relevé > 30 min après : le redémarrage reste en attente (pour la veille)", DB.ba_coupures.find((x: any) => x.id === 9002).verifie === false);

// (11) 1er relevé après la mise à jour (le boîtier n'a pas encore « pw ») : total repris du dernier relevé gardé
DB.devices.push({ id: "dev2", name: "Machine 2", machine_id: "FAS-2", key_hash: sha(KEY2), last_seen: iso(Date.now() - 10 * MIN), info: {} });
DB.device_reports.push({ id: 5000, device_id: "dev2", machine_id: "FAS-2", role: "boitier", raw: RAW(5), received_at: iso(Date.now() - 20 * MIN) });
const nC = DB.ba_coupures.length;
await post({ k: KEY2, premier: false, seq: 3, up: 600, raw: RAW(0), role: "boitier" });
const d2 = DB.devices.find((d: any) => d.id === "dev2");
ok("11. total repris du relevé gardé (5), pas de fausse coupure", d2.info.pw === 5 && DB.ba_coupures.length === nC, d2.info);
await post({ k: KEY2, premier: false, seq: 4, up: 700, raw: RAW(6), role: "boitier" });
ok("11. puis une vraie coupure (5 → 6) : notée", DB.ba_coupures.length === nC + 1 && DB.ba_coupures[nC].device_id === "dev2" && DB.ba_coupures[nC].machine === true);
// (11b) boîtier sans aucun relevé de coupures gardé : une recherche, puis plus avant 6 h
DB.devices.push({ id: "dev5", name: "Machine 5", machine_id: "FAS-5", key_hash: sha("cle-secrete-du-boitier-numero-5"), last_seen: iso(Date.now() - 10 * MIN), info: {} });
const { lectures } = await import(path.join(ICI, "faux-supabase.ts"));
const nL = () => lectures.filter((l: any) => l.t === "device_reports" && /raw, role/.test(l.cols)).length;
const l0 = nL();
await post({ k: "cle-secrete-du-boitier-numero-5", seq: 1, up: 100, raw: RAW(0), role: "boitier" });
const d5 = DB.devices.find((d: any) => d.id === "dev5");
ok("11b. journal introuvable : une recherche, heure notée (pwq)", nL() === l0 + 1 && typeof d5.info.pwq === "string" && d5.info.pws === null, d5.info);
await post({ k: "cle-secrete-du-boitier-numero-5", seq: 2, up: 200, raw: RAW(0), role: "boitier" });
await post({ k: "cle-secrete-du-boitier-numero-5", seq: 3, up: 300 });
ok("11b. relevé suivant : pas de 2e recherche avant 6 h (pwq gardé, même après un signal de vie)", nL() === l0 + 1 && typeof d5.info.pwq === "string", d5.info);
await post({ k: "cle-secrete-du-boitier-numero-5", seq: 4, up: 400, raw: RAW(2, false), role: "boitier" });
ok("11b. relevé complet : journal connu (2), pwq effacé", d5.info.pw === 2 && typeof d5.info.pws === "string" && d5.info.pwq === null, d5.info);
// (12) tout premier message d'un nouveau boîtier (jamais vu) : pas de « coupure »
DB.devices.push({ id: "dev3", name: "Neuf", machine_id: "FAS-3", key_hash: sha("cle-secrete-du-boitier-neuf-3"), last_seen: null, info: {} });
await post({ k: "cle-secrete-du-boitier-neuf-3", premier: true, up: 40, seq: 1, raw: RAW(2, false), role: "boitier" });
ok("12. tout premier message d'un boîtier neuf : rien", DB.ba_coupures.length === nC + 1);
// (13) « up » absent : retour = maintenant
DB.devices.find((d: any) => d.id === "dev3").last_seen = iso(Date.now() - 5 * MIN);
await post({ k: "cle-secrete-du-boitier-neuf-3", premier: true, seq: 1 });
ok("13. « up » absent : redémarrage daté de la réception", DB.ba_coupures.length === nC + 2 && proche(DB.ba_coupures[nC + 1].retour, Date.now()));
// (14) table pas encore créée (v539.sql pas passé) : le boîtier est servi comme avant
const garde = DB.ba_coupures; delete DB.ba_coupures;
const nR = DB.device_reports.length;
dev().last_seen = iso(Date.now() - 50 * MIN);
r = await post({ k: KEY, premier: true, up: 900, seq: 1, raw: RAW(9), role: "boitier" });
ok("14. sans la table : relevé accepté et gardé, réponse ok, rien d'autre", r.s === 200 && r.j.ok === true && DB.device_reports.length === nR + 1, r);
r = await post({ veille: 1 });
ok("14. sans la table : la veille marche", r.s === 200 && r.j.ok === true, r);
DB.ba_coupures = garde;
console.error = ce;
ok("aucune erreur inattendue dans les journaux (sauf table absente en 14)", erreurs.every(m => /ba_coupures|does not exist/.test(m)), erreurs);

console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST BON");
process.exit(ko ? 1 : 0);
