// v5.39 : coupures de courant dans la fonction « ingest » (table ba_coupures) — logique pure + de bout en bout (faux Supabase)
// Les cas viennent du vrai boîtier de la machine #4 (05/12 → 10/12/2026) : horloge de la machine arrêtée (toutes les coupures
// datées 04/12 13:11), journal allégé du boîtier v1.7 (« MA5*BOITIER*PARTIEL »), redémarrage du boîtier (« premier », « up »).
// node --experimental-strip-types --no-warnings tests/ingest/coupures.test.mts
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { createRequire } from "node:module";
const ICI = path.dirname(new URL(import.meta.url).pathname);
const SRC = fs.readFileSync(path.join(ICI, "../../supabase/functions/ingest/index.ts"), "utf8");
let ko = 0; const ok = (n: string, c: boolean, x?: unknown) => { console.log((c ? "  OK   " : "  ÉCHEC ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };

// ---------- 1. Logique pure ----------
console.log("== Logique pure");
{
  const a = SRC.indexOf("// ==== DÉBUT LOGIQUE PURE"), b = SRC.indexOf("// ==== FIN LOGIQUE PURE");
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ba-cut-")), "pur.ts");
  fs.writeFileSync(tmp, SRC.slice(a, b) + "\nexport { lirePow, powNouvelle, powApres, fenetreCoupure, texteCoupure, resume, TEXTE_MAX, POW_MAX };\n");
  const { lirePow, powNouvelle, powApres, fenetreCoupure, texteCoupure, resume, TEXTE_MAX, POW_MAX } = await import(tmp);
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
  // v5.39.9 : l'horloge de la machine marche (pile changée le 30/12/2026) : chaque coupure a sa vraie heure. Journal plein : une
  // coupure de plus chasse la plus ancienne, les lignes changent toujours → on peut de nouveau dire oui ou non
  const RH = (h: string[], partiel = true) => ["DXS*FAS000000001*VA*V1/6*1", "ID1*FAS000000001* FASTER     *0091* *+120*", "VA1*4928320*16609*4928320*16609*0**0",
    ...h.flatMap((x) => ["MA5*POW OFF*" + x, "MA5*POW ON*" + x]), ...(partiel ? ["MA5*BOITIER*PARTIEL"] : []), "DXE*1*1"].join("\r\n") + "\r\n";
  const jours = (de: number, n = 10) => Array.from({ length: n }, (_, i) => "2701" + String(de + i).padStart(2, "0") + "*2230");
  const JH = (h: string[]) => { const x = lirePow(RH(h), "boitier"); return { n: x.n, sig: x.sig, varie: x.varie }; };
  ok("« varie » : une seule coupure, ou dix à la même heure = non ; une seule différente = oui",
    !lirePow(RH(["261231*0141"]), "boitier").varie && !lirePow(R(10), "boitier").varie && !lirePow("", undefined).varie && lirePow(RH(["261231*0141", ...Array(9).fill("261204*1311")]), "boitier").varie);
  ok("journal plein, vraies heures, complet : une de plus (la plus ancienne chassée) = nouvelle", powNouvelle(lirePow(RH(jours(2), false), "boitier"), JH(jours(1))) === true);
  ok("journal plein, vraies heures, complet : les mêmes = rien", powNouvelle(lirePow(RH(jours(1), false), "boitier"), JH(jours(1))) === false);
  ok("journal plein, vraies heures, allégé avec lignes : une de plus = nouvelle ; les mêmes = rien", powNouvelle(lirePow(RH(jours(2)), "boitier"), JH(jours(1))) === true && powNouvelle(lirePow(RH(jours(1)), "boitier"), JH(jours(1))) === false);
  ok("journal plein, vraies heures, allégé SANS lignes = pas de nouvelle coupure (avant : impossible à dire)", powNouvelle(lirePow(RH([]), "boitier"), JH(jours(1))) === false);
  ok("journal plein sans empreinte connue = impossible à dire", powNouvelle(lirePow(RH(jours(1), false), "boitier"), { n: 10, sig: null }) === null);
  // la pile s'use de nouveau : l'horloge s'arrête, les coupures reprennent toutes la même heure
  { let l = jours(1), oui = 0; for (let i = 0; i < 10; i++) { const n = [...l.slice(1), "270201*0000"]; if (powNouvelle(lirePow(RH(n, false), "boitier"), JH(l)) === true) oui++; l = n; }
    ok("horloge de nouveau arrêtée : les 10 coupures suivantes sont vues ; ensuite (toutes pareilles) impossible à dire, comme avant",
      oui === 10 && powNouvelle(lirePow(RH([...l.slice(1), "270201*0000"], false), "boitier"), JH(l)) === null && powNouvelle(lirePow(RH([]), "boitier"), JH(l)) === null, oui); }
  { let faux = 0; for (let k = 0; k < 3000; k++) { const l = Array.from({ length: 10 }, () => "2701" + String(1 + Math.floor(Math.random() * 3)).padStart(2, "0") + "*2230"), x = "2701" + String(1 + Math.floor(Math.random() * 3)).padStart(2, "0") + "*2230";
      const pareil = new Set([...l, x]).size === 1, v = powNouvelle(lirePow(RH([...l.slice(1), x], false), "boitier"), JH(l)); if (v !== (pareil ? null : true)) faux++; }
    ok("3 000 journaux au hasard : une coupure de plus est toujours vue (sauf dix identiques)", faux === 0, faux); }
  const a1 = powApres(lirePow(R(6), "boitier"), J(5)), a2 = powApres(lirePow(R(0), "boitier"), J(5)), a3 = powApres(lirePow(R(0, false), "boitier"), J(5)), a4 = powApres(lirePow("", undefined), J(5));
  ok("journal retenu : allégé avec lignes → nouveau ; sans lignes → celui d'avant ; complet → le sien (même vide) ; signal de vie → celui d'avant",
    a1.n === 6 && a1.sig === J(6).sig && a2.n === 5 && a2.sig === J(5).sig && a3.n === 0 && a3.sig === "" && a4.n === 5, [a1, a2, a3, a4]);
  // fenêtre : à la seconde sous 1 h, à la minute au-delà ; début arrondi vers le bas, fin vers le haut (la coupure est DEDANS)
  const F = (d: string, r: string) => fenetreCoupure(d, r).texte;
  ok("fenêtre : à la seconde (fin arrondie vers le haut : 22:56:12,277 → 22:56:13)", F("2026-12-09T21:54:21.949Z", "2026-12-09T21:56:12.277Z") === "Le 09/12 entre 22:54:21 et 22:56:13 (1 min 52 s au plus)", F("2026-12-09T21:54:21.949Z", "2026-12-09T21:56:12.277Z"));
  ok("fenêtre : heures exactes, rien d'arrondi", F("2026-12-06T21:38:00Z", "2026-12-06T21:48:04Z") === "Le 06/12 entre 22:38:00 et 22:48:04 (10 min 04 s au plus)", F("2026-12-06T21:38:00Z", "2026-12-06T21:48:04Z"));
  ok("fenêtre : moins d'une minute → en secondes", F("2026-12-10T20:52:08Z", "2026-12-10T20:52:50Z") === "Le 10/12 entre 21:52:08 et 21:52:50 (42 s au plus)", F("2026-12-10T20:52:08Z", "2026-12-10T20:52:50Z"));
  ok("fenêtre : même instant → 1 s (jamais 0)", F("2026-12-10T20:52:08.100Z", "2026-12-10T20:52:08.100Z") === "Le 10/12 entre 21:52:08 et 21:52:09 (1 s au plus)", F("2026-12-10T20:52:08.100Z", "2026-12-10T20:52:08.100Z"));
  ok("fenêtre : 1 h ou plus → à la minute (11:35:15,95 → 12:36)", F("2026-12-10T10:01:00.214Z", "2026-12-10T11:35:15.950Z") === "Le 10/12 entre 11:01 et 12:36 (1 h 35 au plus)", F("2026-12-10T10:01:00.214Z", "2026-12-10T11:35:15.950Z"));
  ok("fenêtre : 59 min 59,5 s arrondis à 1 h → à la minute (jamais « 60 min »)", F("2026-12-10T10:00:00.400Z", "2026-12-10T10:59:59.900Z") === "Le 10/12 entre 11:00 et 12:00 (1 h 00 au plus)", F("2026-12-10T10:00:00.400Z", "2026-12-10T10:59:59.900Z"));
  ok("fenêtre : passage de minuit (les deux dates)", F("2026-12-05T22:38:03Z", "2026-12-05T23:40:21Z") === "Entre le 05/12 23:38 et le 06/12 00:41 (1 h 03 au plus)", F("2026-12-05T22:38:03Z", "2026-12-05T23:40:21Z"));
  ok("fenêtre : passage de minuit à la seconde", F("2026-12-05T22:59:50Z", "2026-12-05T23:01:10Z") === "Entre le 05/12 23:59:50 et le 06/12 00:01:10 (1 min 20 s au plus)", F("2026-12-05T22:59:50Z", "2026-12-05T23:01:10Z"));
  ok("fenêtre : heure d'été (UTC+2)", F("2026-07-01T10:00:00Z", "2026-07-01T10:20:00Z") === "Le 01/07 entre 12:00:00 et 12:20:00 (20 min 00 s au plus)", F("2026-07-01T10:00:00Z", "2026-07-01T10:20:00Z"));
  // textes : la date, le début, la fin, la durée au plus, puis ce qui a été coupé
  const t1 = texteCoupure({ depuis: "2026-12-10T10:01:00.214Z", retour: "2026-12-10T11:35:15.950Z", boitier: true, machine: true, precis: true });
  ok("texte : boîtier et machine (10/12 midi)", t1 === "Le 10/12 entre 11:01 et 12:36 (1 h 35 au plus) : boîtier et machine sans courant.", t1);
  const t2 = texteCoupure({ depuis: "2026-12-09T21:54:21.949Z", retour: "2026-12-09T21:56:12.277Z", boitier: false, machine: true, precis: true });
  ok("texte : machine seule, boîtier allumé", t2 === "Le 09/12 entre 22:54:21 et 22:56:13 (1 min 52 s au plus) : machine coupée, boîtier resté allumé.", t2);
  const t3 = texteCoupure({ depuis: "2026-12-05T22:38:03Z", retour: "2026-12-05T23:40:21Z", boitier: true, machine: null, precis: true });
  ok("texte : coupure probable (machine pas lue), passage de minuit", t3 === "Entre le 05/12 23:38 et le 06/12 00:41 (1 h 03 au plus) : le boîtier a redémarré, coupure de courant probable.", t3);
  const t4 = texteCoupure({ depuis: null, retour: "2026-12-10T11:35:15Z", boitier: true, machine: null });
  ok("texte : sans dernier signe de vie", t4 === "Le 10/12 à 12:35 : le boîtier a redémarré, coupure de courant probable.", t4);
  const t5 = texteCoupure({ depuis: "2026-12-06T21:38:00Z", retour: "2026-12-06T21:48:04Z", boitier: null, machine: true, precis: false });
  ok("texte : coupure reprise du journal de la machine (soirs d'avant)", t5 === "Le 06/12 entre 22:38:00 et 22:48:04 (10 min 04 s au plus) : coupure notée par la machine.", t5);
  const t6 = texteCoupure({ depuis: "2026-12-10T20:52:08Z", retour: "2026-12-10T20:53:47.173Z", boitier: true, machine: true, precis: true });
  ok("texte : coupure du 10/12 au soir (boîtier redémarré avec la machine)", t6 === "Le 10/12 entre 21:52:08 et 21:53:48 (1 min 40 s au plus) : boîtier et machine sans courant.", t6);
  // plusieurs notifications ensemble (envoi groupé)
  const cp = (nom: string, texte: string) => ({ type: "coupure", titre: nom + " : coupure de courant", texte });
  let g = resume([cp("Melrose", "A."), cp("Melrose", "B."), cp("Melrose", "C.")]);
  ok("groupé : rien que des coupures d'une machine → « Melrose : 3 coupures de courant », une ligne chacune, la plus récente d'abord", g.titre === "Melrose : 3 coupures de courant" && g.texte === "C.\nB.\nA.", g);
  g = resume([cp("Melrose", "A."), cp("Machine 2", "B.")]);
  ok("groupé : deux machines → le nom devant chaque ligne", g.titre === "Broodautomate : 2 coupures de courant" && g.texte === "Machine 2 — B.\nMelrose — A.", g);
  g = resume([cp("Melrose", "A."), { type: "panne", titre: "Melrose : panne", texte: "x" }]);
  ok("groupé : coupure ET autre chose → résumé habituel (inchangé)", g.titre === "Broodautomate : 2 alertes" && g.texte === "Melrose : coupure de courant · Melrose : panne", g);
  g = resume([cp("Melrose", "A."), { type: "coupure", titre: "Melrose : Coupure de courant", texte: "La machine a redémarré après une coupure (3 en tout)" }]);
  ok("groupé : avec l'ancienne notification du compteur EA7 (« Coupure » avec majuscule) : même machine reconnue", g.titre === "Melrose : 2 coupures de courant" && g.texte === "La machine a redémarré après une coupure (3 en tout)\nA.", g);
  ok("une seule notification : inchangée", JSON.stringify(resume([cp("Melrose", "A.")])) === JSON.stringify({ titre: "Melrose : coupure de courant", texte: "A." }));
  const L = Array.from({ length: 25 }, (_, i) => cp("Melrose", "Le " + String(i + 1).padStart(2, "0") + "/12 entre 22:38:00 et 22:48:04 (10 min 04 s au plus) : coupure notée par la machine."));
  g = resume(L);
  const vues = g.texte.split("\n"), dern = vues[vues.length - 1], m = /^… et (\d+) de plus \(voir l'appli\)$/.exec(dern);
  ok("groupé : trop long (25) → coupé à " + TEXTE_MAX + " signes au plus, lignes entières, « … et N de plus » (N juste)", g.titre === "Melrose : 25 coupures de courant" && g.texte.length <= TEXTE_MAX && !!m
    && vues.length - 1 + Number(m && m[1]) === 25 && vues[0].startsWith("Le 25/12") && vues.slice(0, -1).every((x, i) => x === L[24 - i].texte), [g.texte.length, vues.length, dern]);
}

// ---------- 2. De bout en bout (faux Supabase) ----------
console.log("== De bout en bout");
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ba-cut2-")), "ingest.ts");
fs.writeFileSync(tmp, SRC.replace('import { createClient } from "jsr:@supabase/supabase-js@2";', 'import { createClient } from "' + path.join(ICI, "faux-supabase.ts") + '";'));
let handler: any; const env: Record<string, string> = {};
(globalThis as any).Deno = { env: { get: (k: string) => env[k] }, serve: (h: any) => { handler = h; } };
// appels sortants gardés (messages vers les services de notification : 201 comme Apple/Google ; le reste : « {} »)
const appels: { url: string; body: any }[] = [];
(globalThis as any).fetch = async (url: string, o: any) => { appels.push({ url: String(url), body: o && o.body }); return new Response("{}", { status: /push\.apple\.com|googleapis\.com/.test(String(url)) ? 201 : 200 }); };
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
// début du texte d'une coupure : « Le JJ/MM entre H et H » ou, après minuit, « Entre le JJ/MM H et le JJ/MM H » (H : hh:mm ou hh:mm:ss)
const FEN = "(?:Le \\d\\d/\\d\\d entre \\d\\d:\\d\\d(?::\\d\\d)? et \\d\\d:\\d\\d(?::\\d\\d)?|Entre le \\d\\d/\\d\\d \\d\\d:\\d\\d(?::\\d\\d)? et le \\d\\d/\\d\\d \\d\\d:\\d\\d(?::\\d\\d)?)";
const texteOk = (t: string, duree: string, fin: string) => new RegExp("^" + FEN + " \\(" + duree + " au plus\\) : " + fin + "$").test(t);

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
ok("1. une notification « coupure », pas silencieuse : la date, le début, la fin, la durée au plus (≥ 1 h : à la minute)", coupuresNotif().length === 1 && !coupuresNotif()[0].silencieux
  && /^Melrose : coupure de courant$/.test(coupuresNotif()[0].titre) && texteOk(coupuresNotif()[0].texte, "1 h 3[45]", "boîtier et machine sans courant\\.") && !/:\d\d:\d\d/.test(coupuresNotif()[0].texte), coupuresNotif());
ok("1. coupure notée « annoncée » (notifie_at)", typeof c.notifie_at === "string" && proche(c.notifie_at, Date.now()), c);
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
ok("4. relevé sans coupure : boîtier seul (machine = non), vérifié, AUCUNE notification, pas « annoncée »", c.verifie === true && c.machine === false && c.total === null && coupuresNotif().length === 1 && c.notifie_at == null, c);
// (5) redémarrage : signal de vie, puis relevé avec une coupure de plus (7)
dev().last_seen = iso(Date.now() - 40 * MIN);
await post({ k: KEY, premier: true, up: 160, seq: 1 });   // démarrage 160 s avant (les autres : 79 s, 300 s, 600 s, 900 s : jamais à moins de 20 s)
ok("5. redémarrage en attente", DB.ba_coupures.length === 3 && DB.ba_coupures[2].verifie === false && coupuresNotif().length === 1);
await post({ k: KEY, premier: false, up: 170, seq: 2, raw: RAW(7), role: "boitier" });
c = DB.ba_coupures[2];
ok("5. relevé suivant avec la coupure : machine = oui, total 7, une seule notification", c.verifie === true && c.machine === true && c.total === 7 && coupuresNotif().length === 2, c);
ok("5. notification « boîtier et machine » à la seconde (37 min 20 s au plus : dernier signe 40 min avant, démarrage 160 s avant), annoncée",
  texteOk(coupuresNotif()[1].texte, "37 min 2[0-2] s", "boîtier et machine sans courant\\.") && typeof c.notifie_at === "string", [coupuresNotif()[1], c]);
// (6) le soir : porte ouverte (envoi de la machine), puis relevé avec une coupure de plus, boîtier PAS redémarré
await post({ k: KEY, role: "machine", raw: "DXS*FAS000000001*VA*V1/6*1\r\nEA1*EGS*261204*1311\r\nDXE*1*1\r\n" });
ok("6. envoi de la machine (porte) : pas de coupure", DB.ba_coupures.length === 3);
avant = dev().last_seen;
await post({ k: KEY, premier: false, up: 4000, seq: 9, raw: RAW(8), role: "boitier" });
c = DB.ba_coupures[3];
ok("6. coupure de la machine seule : depuis = message d'avant (la porte), retour = ce relevé", DB.ba_coupures.length === 4 && c.boitier === false && c.machine === true && c.depuis === avant && proche(c.retour, Date.now()) && c.total === 8, c);
ok("6. notification « machine coupée, boîtier resté allumé » (quelques ms entre les deux messages → 1 ou 2 s), annoncée", coupuresNotif().length === 3 && texteOk(coupuresNotif()[2].texte, "[12] s", "machine coupée, boîtier resté allumé\\.") && typeof c.notifie_at === "string", coupuresNotif()[2]);
await post({ k: KEY, premier: false, up: 4100, seq: 10, raw: RAW(8), role: "boitier" });
await post({ k: KEY, premier: false, up: 4200, seq: 11, raw: RAW(0), role: "boitier" });
ok("6. le même relevé renvoyé (réponse perdue), puis un allégé sans coupure : rien de plus", DB.ba_coupures.length === 4 && coupuresNotif().length === 3 && dev().info.pw === 8, dev().info);
// (7) journal plein (10) : redémarrage puis relevé sans lignes → machine inconnue : noté, SANS notification (v5.39.2)
dev().info.pw = 10; dev().last_seen = iso(Date.now() - 20 * MIN);
await post({ k: KEY, premier: true, up: 600, seq: 1, raw: RAW(0), role: "boitier" });
c = DB.ba_coupures[4];
ok("7. journal plein : machine = impossible à dire (null), vérifiée, notée dans l'historique, AUCUNE notification (v5.39.2)", c.machine === null && c.verifie === true && coupuresNotif().length === 3, [c, coupuresNotif().length]);
// (7b) v5.39.9 : journal plein, mais l'horloge de la machine marche : coupure confirmée, boîtier seul reconnu
{
  const H = (de: number) => Array.from({ length: 10 }, (_, i) => "2701" + String(de + i).padStart(2, "0") + "*2230");
  const RW = (h: string[], partiel = true) => ["DXS*FAS000000001*VA*V1/6*1", "ST*001*0001", "ID1*FAS000000001* FASTER     *0091* *+120*", "ID5*270111*2231", "VA1*4928320*16609*4928320*16609*0**0", "PA1*11*300*1100*0**1**0*99", "PA2*1005*300120*1005",
    ...h.flatMap((x) => ["MA5*POW OFF*" + x, "MA5*POW ON*" + x]), ...(partiel ? ["MA5*BOITIER*PARTIEL"] : []), "G85*5A5A", "SE*20*001*0001", "DXE*1*1"].join("\r\n") + "\r\n";
  const garde = DB.ba_coupures.slice(), gardeN = DB.ba_notifications.slice(), info = Object.assign({}, dev().info);
  const n0 = DB.ba_coupures.length, c0 = coupuresNotif().length;
  dev().info = Object.assign({}, info, { pw: null, pws: null, pwq: iso(Date.now()) }); dev().last_seen = iso(Date.now() - 5 * MIN);
  await post({ k: KEY, premier: false, up: 700, seq: 40, raw: RW(H(1), false), role: "boitier" });
  ok("7b. relevé complet : journal plein retenu, « pas toutes à la même heure » (pwv)", dev().info.pw === 10 && dev().info.pwv === true && DB.ba_coupures.length === n0, dev().info);
  dev().last_seen = iso(Date.now() - 60 * MIN);
  await post({ k: KEY, premier: true, up: 1500, seq: 1, raw: RW([]), role: "boitier" });
  let d = DB.ba_coupures[n0];
  ok("7b. boîtier redémarré, aucune coupure nouvelle : machine = non (boîtier seul), aucune notification", d && d.machine === false && d.verifie === true && coupuresNotif().length === c0, d);
  ok("7b. « pwv » gardé après un relevé sans lignes et un signal de vie", dev().info.pwv === true && (await post({ k: KEY, premier: false, up: 400, seq: 2 })).j.ok && dev().info.pwv === true && dev().info.pw === 10, dev().info);
  dev().last_seen = iso(Date.now() - 60 * MIN);
  await post({ k: KEY, premier: true, up: 1600, seq: 1, raw: RW(H(2)), role: "boitier" });
  d = DB.ba_coupures[n0 + 1];
  ok("7b. vraie coupure (allégé avec les nouvelles lignes) : machine = oui, une notification", d && d.machine === true && coupuresNotif().length === c0 + 1, d);
  dev().last_seen = iso(Date.now() - 60 * MIN);
  await post({ k: KEY, premier: true, up: 1700, seq: 1, raw: RW(H(3), false), role: "boitier" });
  d = DB.ba_coupures[n0 + 2];
  ok("7b. vraie coupure vue par un relevé COMPLET : machine = oui, une notification (avant : impossible à dire, rien)", d && d.machine === true && coupuresNotif().length === c0 + 2, d);
  await post({ k: KEY, premier: false, up: 900, seq: 3, raw: RW(H(3), false), role: "boitier" });
  ok("7b. le même relevé complet encore une fois : rien de plus", DB.ba_coupures.length === n0 + 3 && coupuresNotif().length === c0 + 2);
  DB.ba_coupures.length = 0; DB.ba_coupures.push(...garde); DB.ba_notifications.length = 0; DB.ba_notifications.push(...gardeN); dev().info = info;
}
// (8) relevés complets : 4 après 3 = coupure de la machine ; puis 4 = rien
dev().info.pw = 3;
await post({ k: KEY, premier: false, up: 5000, seq: 20, raw: RAW(4, false), role: "boitier" });
ok("8. relevé complet 3 → 4 : coupure de la machine seule", DB.ba_coupures.length === 6 && DB.ba_coupures[5].boitier === false && DB.ba_coupures[5].total === 4 && dev().info.pw === 4, DB.ba_coupures[5]);
await post({ k: KEY, premier: false, up: 5100, seq: 21, raw: RAW(4, false), role: "boitier" });
ok("8. relevé complet 4 → 4 : rien", DB.ba_coupures.length === 6);
// (9) veille : redémarrage toujours sans relevé après 30 min (machine pas lue) → noté « vérifié », SANS notification (v5.39.2)
DB.ba_coupures.push({ id: 9001, device_id: "dev4", machine_id: "FAS-BXZRNPD", depuis: iso(Date.now() - 80 * MIN), retour: iso(Date.now() - 41 * MIN), vu_at: iso(Date.now() - 40 * MIN), boitier: true, machine: null, verifie: false, total: null, precis: true });
const n9 = coupuresNotif().length;
r = await post({ veille: 1 });
const c9 = DB.ba_coupures.find((x: any) => x.id === 9001);
ok("9. veille : vérifiée (machine inconnue), notée traitée, AUCUNE notification (v5.39.2)", r.j.ok && c9.verifie === true && c9.machine === null && coupuresNotif().length === n9 && typeof c9.notifie_at === "string", [c9, coupuresNotif().length - n9]);
await post({ veille: 1 });
ok("9. veille suivante : toujours rien", coupuresNotif().length === n9);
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

// (15) les coupures d'avant (reprises du journal de la machine, coupure du 10/12 au soir ajoutée à la main) : annoncées par la veille,
//      ensemble — UNE notification sur le téléphone, qui les donne toutes, la plus récente d'abord ; jamais le redémarrage du boîtier
//      seul ; chaque appareil selon ses réglages ; rien en double ; une annonce ratée est reprise à la veille suivante.
//      Les 8 vraies lignes de la machine #4 (base du 11/12/2026, heures UTC) ; le message est déchiffré comme sur l'iPhone.
const ece = createRequire(import.meta.url)(path.join(ICI, "../node_modules/http_ece"));
const bu = (x: Buffer | Uint8Array) => Buffer.from(x).toString("base64url");
const navigateur = (adresse: string) => { const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys(); const auth = crypto.randomBytes(16);
  return { ecdh, auth, abo: { endpoint: adresse, keys: { p256dh: bu(ecdh.getPublicKey()), auth: bu(auth) } } }; };
const dechiffrer = (n: any, a: any) => JSON.parse(ece.decrypt(Buffer.from(a.body), { version: "aes128gcm", privateKey: n.ecdh, authSecret: bu(n.auth) }).toString("utf8"));
DB.ba_notifications.forEach((n: any) => { n.envoye_at = n.envoye_at || iso(Date.now()); });    // celles des essais d'avant : déjà parties
const vraie = (id: number, depuis: string, retour: string, o: any = {}) => Object.assign({ id, device_id: "dev4", machine_id: "FAS-BXZRNPD", depuis, retour, vu_at: retour,
  boitier: null, machine: true, verifie: true, total: id, precis: false, notifie_at: null }, o);
DB.ba_coupures = [
  vraie(1, "2026-12-05T23:38:03Z", "2026-12-05T23:40:21Z"), vraie(2, "2026-12-06T21:38:00Z", "2026-12-06T21:48:04Z"),
  vraie(3, "2026-12-07T22:33:41Z", "2026-12-07T22:35:27Z"), vraie(4, "2026-12-08T22:00:16Z", "2026-12-08T22:02:32Z"),
  vraie(5, "2026-12-09T21:54:21Z", "2026-12-09T21:56:12Z"),
  vraie(6, "2026-12-10T10:01:00Z", "2026-12-10T11:35:15.951Z", { boitier: true, precis: true, vu_at: "2026-12-10T11:36:35Z" }),
  vraie(7, "2026-12-10T09:55:38.949Z", "2026-12-10T09:55:42.214Z", { boitier: true, machine: false, total: 5, precis: true, vu_at: "2026-12-10T09:57:01.501Z" }),
  vraie(8, "2026-12-10T20:52:08Z", "2026-12-10T20:53:47.173Z", { boitier: true, precis: true, total: 7, vu_at: "2026-12-10T20:56:07Z" })];
const iphone = navigateur("https://web.push.apple.com/IPHONE-AMOR"), bureau = navigateur("https://fcm.googleapis.com/fcm/send/BUREAU");
DB.ba_push_tokens.push({ token: JSON.stringify(iphone.abo), appareil: "web-ios", operateur: false, prefs: {} },
  { token: JSON.stringify(bureau.abo), appareil: "web", operateur: false, prefs: { alertes: false } });     // celui-ci a coupé « alertes »
appels.length = 0;
const n15 = coupuresNotif().length;
r = await post({ veille: 1 });
const ann = coupuresNotif().slice(n15);
ok("15. veille : 7 annonces (5 soirs d'avant, 10/12 midi, 10/12 au soir) ; rien pour le redémarrage du boîtier seul (7)", r.j.ok && ann.length === 7
  && DB.ba_coupures.filter((x: any) => x.notifie_at).map((x: any) => x.id).join() === "1,2,3,4,5,6,8" && DB.ba_coupures.find((x: any) => x.id === 7).notifie_at == null, DB.ba_coupures.map((x: any) => [x.id, x.notifie_at]));
ok("15. chaque annonce : « Melrose : coupure de courant », pas silencieuse, clé = boîtier + heure du retour, dans l'ordre des dates",
  ann.every((n: any, i: number) => n.titre === "Melrose : coupure de courant" && !n.silencieux && n.cle === "coupure|dev4|" + new Date(DB.ba_coupures.filter((x: any) => x.id !== 7)[i].retour).toISOString()), ann.map((n: any) => n.cle));
const versI = appels.filter(a => a.url === iphone.abo.endpoint), versB = appels.filter(a => a.url === bureau.abo.endpoint);
ok("15. UN seul message pour les 7 vers l'iPhone ; rien vers l'appareil qui a coupé les alertes", versI.length === 1 && versB.length === 0, appels.map(a => a.url));
const recu = versI.length ? dechiffrer(iphone, versI[0]) : {};
const ATTENDU = [
  "Le 10/12 entre 21:52:08 et 21:53:48 (1 min 40 s au plus) : boîtier et machine sans courant.",
  "Le 10/12 entre 11:01 et 12:36 (1 h 35 au plus) : boîtier et machine sans courant.",
  "Le 09/12 entre 22:54:21 et 22:56:12 (1 min 51 s au plus) : coupure notée par la machine.",
  "Le 08/12 entre 23:00:16 et 23:02:32 (2 min 16 s au plus) : coupure notée par la machine.",
  "Le 07/12 entre 23:33:41 et 23:35:27 (1 min 46 s au plus) : coupure notée par la machine.",
  "Le 06/12 entre 22:38:00 et 22:48:04 (10 min 04 s au plus) : coupure notée par la machine.",
  "Le 06/12 entre 00:38:03 et 00:40:21 (2 min 18 s au plus) : coupure notée par la machine."];
ok("15. reçu sur l'iPhone : « Melrose : 7 coupures de courant », les 7 dates avec début, fin et durée, la plus récente d'abord, page Alertes",
  recu.titre === "Melrose : 7 coupures de courant" && recu.texte === ATTENDU.join("\n") && recu.vue === "alerts", recu);
ok("15. la cloche de l'appli : une ligne par coupure, même texte", ann.map((n: any) => n.texte).reverse().join("\n") === ATTENDU.join("\n"), ann.map((n: any) => n.texte));
ok("15. annonces marquées envoyées", ann.every((n: any) => n.envoye_at));
appels.length = 0;
r = await post({ veille: 1 });
ok("15. veille suivante : rien de plus (ni annonce, ni message)", r.j.ok && coupuresNotif().length === n15 + 7 && appels.length === 0, appels.map(a => a.url));
// une annonce ratée (table des notifications en panne) : la coupure reste à annoncer, reprise à la veille suivante
const t9 = Math.floor(Date.now() / 1000) * 1000;      // à la seconde pile : 2 min 00 s exactement
DB.ba_coupures.push(vraie(9, iso(t9 - 12 * MIN), iso(t9 - 10 * MIN), { boitier: true, precis: true, total: 8, vu_at: iso(t9 - 9 * MIN) }));
const gardeN = DB.ba_notifications; delete DB.ba_notifications;
r = await post({ veille: 1 });
ok("15. notifications en panne : veille ok, coupure PAS notée annoncée", r.s === 200 && r.j.ok && DB.ba_coupures.find((x: any) => x.id === 9).notifie_at == null, r);
DB.ba_notifications = gardeN; appels.length = 0;
r = await post({ veille: 1 });
const c15 = DB.ba_coupures.find((x: any) => x.id === 9), seule = appels.filter(a => a.url === iphone.abo.endpoint);
const recu2 = seule.length ? dechiffrer(iphone, seule[0]) : {};
ok("15. réparé : annoncée à la veille suivante, un message (une seule coupure : son titre et son texte)", typeof c15.notifie_at === "string" && coupuresNotif().length === n15 + 8 && seule.length === 1
  && recu2.titre === "Melrose : coupure de courant" && texteOk(recu2.texte, "2 min 00 s", "boîtier et machine sans courant\\."), [c15, recu2]);
// (16) v5.39.1 : le boîtier redémarre seul (machine = non) : rien de spécial pour 1 ou 2 en 24 h (juste l'historique), UNE alerte au 3e,
//      pas de 2e alerte pour la même série (4e redémarrage compris), rien pour les coupures qui ont aussi coupé la machine, ni pour les vieux redémarrages
DB.ba_coupures = DB.ba_coupures.filter((x: any) => x.id !== 7);        // (le redémarrage seul du 10/12 : hors sujet ici, ses heures dépendent de la date du jour)
const infosRedem = () => DB.ba_notifications.filter((n: any) => n.type === "info" && /^redem\|/.test(n.cle));
const seul = (id: number, ms: number) => vraie(id, iso(ms - 80000), iso(ms), { boitier: true, machine: false, precis: true, vu_at: iso(ms + 60000), total: 30 + id });
const T0 = Math.floor(Date.now() / 1000) * 1000 - 5 * MIN;
DB.ba_coupures.push(seul(20, T0 - 30 * 3600 * 1000));                  // vieux (plus de 24 h) : ne compte pas
DB.ba_coupures.push(seul(21, T0 - 10 * 3600 * 1000), seul(22, T0 - 6 * 3600 * 1000));
appels.length = 0; const n16 = infosRedem().length;
r = await post({ veille: 1 });
ok("16. 2 redémarrages seuls en 24 h (+1 vieux) : pas d'alerte, pas de message", r.j.ok && infosRedem().length === n16 && appels.length === 0, [infosRedem().length, appels.map(a => a.url)]);
DB.ba_coupures.push(seul(23, T0 - 1 * 3600 * 1000));
appels.length = 0;
r = await post({ veille: 1 });
ok("16. v5.39.2 : 3 redémarrages seuls en 24 h : AUCUNE alerte (coupée à la demande d'Amor), rien sur les téléphones", r.j.ok && infosRedem().length === n16 && appels.length === 0, [infosRedem().length - n16, appels.map(a => a.url)]);
DB.ba_coupures.push(seul(24, T0 - 2 * MIN));
r = await post({ veille: 1 });
ok("16. 4 redémarrages seuls : toujours aucune alerte ; les lignes restent dans l'historique", r.j.ok && infosRedem().length === n16 && DB.ba_coupures.filter((x: any) => x.machine === false && x.id >= 20).length === 5, infosRedem().slice(n16));
// une coupure de courant (machine coupée aussi) ou un redémarrage pas encore vérifié ne comptent pas
DB.ba_coupures = DB.ba_coupures.filter((x: any) => !(x.id >= 20 && x.id <= 24));
DB.ba_coupures.push(seul(30, T0 - 3 * MIN), seul(31, T0 - 2 * MIN), vraie(32, iso(T0 - 90000), iso(T0 - MIN), { boitier: true, machine: true, precis: true }),
  Object.assign(seul(33, T0 - 30000), { verifie: false, machine: null }));
r = await post({ veille: 1 });
ok("16. 2 redémarrages seuls + 1 coupure machine + 1 pas vérifié : pas d'alerte", r.j.ok && infosRedem().length === n16, infosRedem().slice(n16));
// sans la table : la veille marche
const gardeC = DB.ba_coupures; delete DB.ba_coupures;
r = await post({ veille: 1 });
ok("16. sans la table : la veille marche", r.s === 200 && r.j.ok === true, r);
DB.ba_coupures = gardeC;
console.error = ce;
ok("aucune erreur inattendue dans les journaux (sauf table absente en 14)", erreurs.every(m => /ba_coupures|does not exist/.test(m)), erreurs);

console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST BON");
process.exit(ko ? 1 : 0);
