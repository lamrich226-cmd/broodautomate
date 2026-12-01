// Essai v1.7 : relevés ALLÉGÉS du boîtier (« seulement ce qui a changé ») + mémoire des événements de Broodautomate (v5.37).
// 1. La logique du boîtier (filtre.h, outil allege_outil.cpp) : quand il envoie, complet ou allégé, avec ou sans température.
// 2. Broodautomate lit chaque relevé allégé : mêmes ventes, et EXACTEMENT les mêmes nouveaux événements, activations
//    et coupures que s'il avait reçu le relevé complet (ancienne façon : comparaison au relevé d'avant).
//   node test_allege.mjs        (demande g++ ; toutes les données sont INVENTÉES, aucune donnée réelle)
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";
import { scenario } from "./releves_inventes.mjs";

const ici = dirname(fileURLToPath(import.meta.url));
const dossier = mkdtempSync(join(tmpdir(), "allege-"));
const exe = join(dossier, "allege_outil");
execFileSync("g++", ["-std=gnu++17", "-O1", "-I" + join(ici, "../broodautomate_lilygo"), join(ici, "allege_outil.cpp"), "-o", exe]);

const ctx = { console };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext("var BA = window.BA = {}; var BA_CONFIG = { app: {} }; BA.Model = { H: 3600000, MIN: 60000, DAY: 86400000, EVENTS: {} };", ctx);
vm.runInContext(readFileSync(join(ici, "../../js/evadts-parser.js"), "utf8"), ctx);
vm.runInContext(readFileSync(join(ici, "../../js/reel.js"), "utf8"), ctx);
const P = vm.runInContext("BA.EvaDts", ctx), R = vm.runInContext("BA.Reel", ctx);
const copie = (o) => JSON.parse(JSON.stringify(o));

const { etapes, UTC0 } = scenario(P);

// ---------- Le boîtier (outil C++ = filtre.h, comme boitier.cpp) ----------
const plan = etapes.map((x, i) => {
  const f = join(dossier, `releve_${i + 1}.txt`); writeFileSync(f, x.texte, "latin1");
  const o = Object.assign({ controle: 0, demande: 0, perdu: 0, oubli: 0, utc: UTC0 + i * 60 }, x.o);
  return `${f} controle=${o.controle} demande=${o.demande} utc=${o.utc} perdu=${o.perdu} oubli=${o.oubli}`;
}).join("\n") + "\n";
writeFileSync(join(dossier, "plan.txt"), plan);
const res = execFileSync(exe, [join(dossier, "plan.txt"), dossier], { encoding: "utf8" }).trim().split("\n").map((l) => {
  const o = {}; l.split(" ").slice(1).forEach((kv) => { const [k, v] = kv.split("="); o[k] = Number(v); }); return o;
});
const envoye = (i) => readFileSync(join(dossier, `sortie_${i + 1}.txt`), "latin1");

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("  ✔ " + m); };
const lire = (t) => copie(P.parse(t));

// ---------- 1. Ce que le boîtier décide ----------
console.log("== 1. Décisions du boîtier");
const attendu = [
  // [envoyer, complet, température]
  [1, 1, 1], [0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, 0], [1, 0, 1], [1, 0, 0],
  [1, 0, 0], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 0, 0], [1, 1, 1], [1, 1, 1],
];
attendu.forEach(([e, c, t], i) => assert.deepEqual([res[i].envoyer, res[i].complet, res[i].temp], [e, c, t], `étape ${i + 1}`));
ok(true, "19 lectures : envoi, complet ou allégé, température : comme prévu à chaque étape");
const marque = (t) => /\r\nMA5\*BOITIER\*PARTIEL\r\n/.test(t);
etapes.forEach((x, i) => { if (res[i].envoyer) assert.equal(marque(envoye(i)), !res[i].complet, `marque étape ${i + 1}`); });
ok(true, "ligne MA5*BOITIER*PARTIEL dans chaque relevé allégé, jamais dans un relevé complet");
etapes.forEach((x, i) => { if (res[i].envoyer) { const a = lire(envoye(i)); assert.ok(a.g85.present && a.g85.ok === true && a.se.ok === true, `G85/SE étape ${i + 1}`); } });
ok(true, "chaque relevé envoyé : contrôle G85 et nombre de lignes SE corrects (Broodautomate l'accepte)");
{
  const a3 = envoye(2);
  ok(!/\r\nEA1\*|\r\nEA2\*|MA5\*ERROR|MA5\*POW|MA5\*TEMPER/.test(a3) && /\r\nPA1\*11\*/.test(a3) && /\r\nLA1\*0\*19\*/.test(a3),
    "vente seule : compteurs complets, aucune ligne du journal répétée");
  const a4 = envoye(3);
  ok((a4.match(/\r\nEA1\*/g) || []).length === 2 && /EA2\*EGS\*\*\*\*1/.test(a4) && /EA2\*EGT\*\*\*\*0/.test(a4), "porte ouverte : seulement EGS et EGT");
  const a7 = envoye(6);
  ok((a7.match(/EA1\*E45\*/g) || []).length === 2 && (a7.match(/MA5\*ERROR\*\d+\*\d+\*45\*54/g) || []).length === 2 && !/E98/.test(a7),
    "même panne une 2e fois : le groupe E45 et 45/54 en entier (2 lignes), rien d'autre");
  const a9 = envoye(8);
  ok((a9.match(/MA5\*TEMPER\*/g) || []).length === 1 && /MA5\*TEMPER\*\d+\*\d+\*\+63/.test(a9), "température : une seule ligne, la plus récente (6,3 °C)");
  const a11 = envoye(10);
  ok(/EA1\*EIO\*/.test(a11) && /MA5\*ERROR\*\d+\*\d+\*93\*0/.test(a11), "envoi perdu : la panne repart avec le relevé suivant");
  const a1 = envoye(0);
  ok((a1.match(/MA5\*TEMPER\*/g) || []).length === 1, "relevé complet : une seule température (plus jamais 96 lignes)");
  ok(!/CA1|TA2|ID4|INDXPR/.test(a1), "lignes inutiles retirées (comme la v1.3)");
}
const tailles = etapes.map((x, i) => [x.texte.length, envoye(i).length]);
const allege = tailles.filter((t, i) => res[i].envoyer && !res[i].complet).map((t) => t[1]);
const complets = tailles.filter((t, i) => res[i].envoyer && res[i].complet).map((t) => t[1]);
const moy = (l) => Math.round(l.reduce((a, x) => a + x, 0) / l.length);
ok(moy(allege) < moy(complets) * 0.75, `taille : relevé allégé ${moy(allege)} octets en moyenne, complet ${moy(complets)} octets`);
ok(res.every((r) => r.memoire > 0 && r.memoire < 4000), "mémoire du boîtier toujours écrite en moins de 4000 caractères (limite de la NVS)");

// ---------- 2. Broodautomate lit les relevés allégés comme les complets ----------
console.log("\n== 2. Broodautomate : mêmes ventes et mêmes événements qu'avec les relevés complets");
const sans = (nv) => ({ eva: nv.eva, fas: nv.fas, pow: nv.pow, activations: nv.activations });
let precComplet = null, precEnvoye = null, mem = null, nRecus = 0;
etapes.forEach((x, i) => {
  if (!res[i].envoyer || (x.o && x.o.perdu)) return;            // pas envoyé, ou perdu en route : le serveur ne l'a pas
  const complet = P.toAudit(lire(x.texte)), recu = P.toAudit(lire(envoye(i)));
  const partiel = R.relevePartiel(envoye(i));
  assert.equal(partiel, !res[i].complet, `marque lue, étape ${i + 1}`);
  // ventes : identiques
  if (precComplet && precComplet.machineId === complet.machineId) {
    assert.deepEqual(copie(P.compare(precEnvoye, recu)), copie(P.compare(precComplet, complet)), `ventes étape ${i + 1}`);
  }
  assert.equal(recu.total_count, complet.total_count, `total étape ${i + 1}`);
  // événements : l'ancienne façon (relevés complets, comparaison au relevé d'avant) = la nouvelle (mémoire)
  const autreMachine = precComplet && precComplet.machineId !== complet.machineId;
  const ancien = copie(P.nouveautes(precComplet && !autreMachine ? precComplet.errors : null, complet.errors));
  const s = copie(R.suiviEvenements(autreMachine ? null : mem, precEnvoye && !autreMachine ? precEnvoye.errors : null, recu.errors, partiel));
  assert.deepEqual(sans(s.nv), sans(ancien), `événements étape ${i + 1}`);
  mem = s.mem; precComplet = complet; precEnvoye = recu; nRecus++;
});
ok(nRecus >= 15, `${nRecus} relevés reçus : à chaque fois mêmes ventes par sélection et mêmes nouveaux événements, activations et coupures`);
{
  // à la main : la 2e panne E45 (étape 7) est bien vue comme NOUVELLE (1 de plus), alors que le relevé d'avant n'avait pas E45
  const r6 = P.toAudit(lire(envoye(5))), r7 = P.toAudit(lire(envoye(6)));
  const m6 = R.suiviEvenements(null, null, P.toAudit(lire(envoye(0))).errors, false).mem;
  const s6 = R.suiviEvenements(m6, null, r6.errors, true);
  const s7 = copie(R.suiviEvenements(s6.mem, r6.errors, r7.errors, true));
  ok(s7.nv.eva.length === 1 && s7.nv.eva[0].code === "E45" && s7.nv.eva[0].nouveaux === 1 && s7.nv.fas.length === 1 && s7.nv.fas[0].nouveaux === 1,
    "la même panne une 2e fois : 1 nouvelle (et pas 2), en EVA-DTS comme en erreur FAS");
  // sans la mémoire (ancienne appli) : le relevé complet du jour, comparé au relevé allégé d'avant, ferait revenir de vieilles
  // pannes comme « nouvelles ». C'est pour ça que Broodautomate v5.37 doit être publié AVANT de téléverser le boîtier v1.7.
  const naif = copie(P.nouveautes(P.toAudit(lire(envoye(10))).errors, P.toAudit(lire(envoye(12))).errors));
  ok(naif.eva.length > 0, `(contrôle : l'ancienne comparaison verrait ${naif.eva.length} vieux événements « nouveaux » → la mémoire de la v5.37 est indispensable)`);
}
{
  // relevé complet après des allégés : AUCUN vieil événement ne revient comme nouveau
  const i13 = 12;
  const avant = R.suiviEvenements(null, null, P.toAudit(lire(envoye(0))).errors, false).mem;
  let m = avant, prec = P.toAudit(lire(envoye(0)));
  for (let i = 1; i <= i13; i++) {
    if (!res[i].envoyer || (etapes[i].o && etapes[i].o.perdu)) continue;
    const r = P.toAudit(lire(envoye(i)));
    const s = copie(R.suiviEvenements(m, prec.errors, r.errors, R.relevePartiel(envoye(i))));
    if (i === i13) ok(s.nv.eva.length === 0 && s.nv.fas.length === 0 && s.nv.pow.length === 0, "relevé complet du jour après des allégés : aucune vieille panne ne revient comme nouvelle");
    m = s.mem; prec = r;
  }
}
// ---------- 2 bis. Supabase (fonction ingest) : notifications d'événements et porte ----------
// Le serveur lit chaque relevé reçu (lireReleve, la vraie fonction de index.ts) : il notifie les événements dont la clé est
// nouvelle (les clés déjà notées sont ignorées) et garde l'état de la porte d'avant si le relevé n'en parle pas.
console.log("\n== 2 bis. Supabase (fonction ingest) : mêmes notifications d'événements et même état de la porte");
{
  const src = readFileSync(join(ici, "../../supabase/functions/ingest/index.ts"), "utf8");
  const a = src.indexOf("// ==== DÉBUT LOGIQUE PURE"), b = src.indexOf("// ==== FIN LOGIQUE PURE");
  assert.ok(a > 0 && b > a, "logique pure de la fonction ingest introuvable");
  const lecteur = join(dossier, "lire_ingest.mts");
  writeFileSync(lecteur, 'import { readFileSync } from "node:fs";\n' + src.slice(a, b) +
    '\nconsole.log(JSON.stringify(JSON.parse(readFileSync(process.argv[2], "utf8")).map((f: string) => lireReleve(readFileSync(f, "latin1")))));\n');
  const recus = etapes.map((x, i) => i).filter((i) => res[i].envoyer && !(etapes[i].o && etapes[i].o.perdu));
  const liste = join(dossier, "liste_ingest.json");
  writeFileSync(liste, JSON.stringify([...recus.map((i) => join(dossier, `releve_${i + 1}.txt`)), ...recus.map((i) => join(dossier, `sortie_${i + 1}.txt`))]));
  const L = JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", lecteur, liste], { encoding: "utf8" }));
  const suivre = (lectures) => {
    const vus = new Set(); let porte = null;
    return lectures.map((l) => {
      const nouveaux = l.evs.map((e) => e.cle).filter((k) => !vus.has(k)); nouveaux.forEach((k) => vus.add(k));
      if (l.porte !== null) porte = l.porte;
      return { nouveaux: nouveaux.sort(), porte };
    });
  };
  const sa = suivre(L.slice(0, recus.length)), sb = suivre(L.slice(recus.length));
  recus.forEach((i, j) => assert.deepEqual(sb[j], sa[j], `ingest, étape ${i + 1}`));
  ok(true, `${recus.length} relevés reçus par la fonction ingest : à chaque fois les mêmes nouvelles notifications et le même état de la porte qu'avec les relevés complets`);
  ok(sa.some((s) => s.nouveaux.length) && sa.some((s) => s.porte === true) && sa.some((s) => s.porte === false),
    "(contrôle : le scénario a bien des pannes nouvelles, une porte ouverte puis refermée)");
}

// ---------- 3. Mémoire abîmée ----------
console.log("\n== 3. Mémoire du boîtier");
{
  const f = join(dossier, "plan2.txt");
  writeFileSync(f, `${join(dossier, "releve_1.txt")} utc=${UTC0}\n${join(dossier, "releve_1.txt")} oubli=1 utc=${UTC0 + 60}\n`);
  const r = execFileSync(exe, [f, dossier], { encoding: "utf8" }).trim().split("\n");
  ok(/complet=1/.test(r[0]) && /complet=1/.test(r[1]), "mémoire effacée (commande « oublie ») : relevé complet");
}
console.log(`\n${n} vérifications des relevés allégés : OK`);
