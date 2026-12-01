// Essai v1.7 avec le PROGRAMME COMPLET du boîtier (boitier.cpp) dans le simulateur (modem A7670 et machine FAS simulés) :
//   1. mémoire vide → relevé complet, puis seulement ce qui change (vente, porte, panne, température) ;
//   2. coupure de courant (2e lancement dans le même dossier) → mémoire retrouvée : PAS de relevé complet renvoyé ;
//   3. même chose en UDP (carte 1NCE) : la mémoire n'avance qu'avec la confirmation du serveur.
//   node test_allege_sim.mjs        (demande g++ et bash ; relevé INVENTÉ, aucune donnée réelle)
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";

const ici = dirname(fileURLToPath(import.meta.url));
const racine = mkdtempSync(join(tmpdir(), "allege-sim-"));
cpSync(join(ici, "../broodautomate_lilygo"), join(racine, "lilygo/broodautomate_lilygo"), { recursive: true });
cpSync(ici, join(racine, "lilygo/essais"), { recursive: true });
const sim = join(racine, "lilygo/essais/sim");

const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext("var BA = window.BA = {};", ctx);
vm.runInContext(readFileSync(join(ici, "../../js/evadts-parser.js"), "utf8"), ctx);
const P = vm.runInContext("BA.EvaDts", ctx);

// relevé INVENTÉ (format Power Lift, horloge arrêtée) avec les valeurs que le simulateur sait changer
const corps = ["ST*001*0001", "ID1*FAS000000001* FASTER     *0091* *+120*", "ID4*2*39", "ID5*261030*1442",
  "VA1*637720*2236*637720*2236*0**0", "CA1***", "DA2*637720*2230*100*10",
  "PA1*11*250*1100*0**1**0*99", "PA2*1500*375000*6", "PA1*15*250*1500*0**1**0*99", "PA2*736*262720*4",
  "LA1*0*11*250*6*1500", "LA1*0*15*250*4*736",
  "EA1*E98*220414*1512***+120", "EA2*E98****1", "EA1*E98*220414*1512***+120", "EA2*E98****1",
  "EA1*EGS*220414*1512***+120", "EA2*EGS****0", "EA1*EGT*220414*1512***+120", "EA2*EGT****1",
  "EA3*0*261030*1442**261030*1400***1200*0",
  "MA5*ERROR*220414*1512*98*240", "MA5*ERROR*220414*1512*98*240", "MA5*INDXPR*1*2*3",
  "MA5*POW OFF*220414*1512", "MA5*POW ON*220414*1512", "MA5*POW OFF*220414*1512", "MA5*POW ON*220414*1512",
  "MA5*TEMPER*220414*1512*+45", "MA5*TEMPER*220414*1512*+46"];
const l = ["DXS*FAS000000001*VA*V1/6*1", ...corps, "G85*" + P.calculerG85(["DXS", ...corps].join("\r\n"))];
l.push(`SE*${l.length}*0001`, "DXE*1*1");
const fichier = join(racine, "releve_invente.txt");
writeFileSync(fichier, l.join("\r\n") + "\r\n", "latin1");

const lancer = (sc, env = {}) => execFileSync("bash", ["./lancer.sh", sc, "0"], { cwd: sim, env: Object.assign({}, process.env, { RELEVE: fichier }, env), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const dossier = join(sim, "build_allege");
const releves = (f) => readFileSync(f, "utf8").split("\n").filter((x) => x.trim()).map((x) => JSON.parse(x)).filter((j) => j.raw);
// UDP : morceaux « U1|n°|i|total|texte » remis ensemble
const relevesUdp = (f) => {
  const m = {};
  readFileSync(f, "utf8").split("\n").filter((x) => x.startsWith("U1|")).forEach((x) => {
    const p = x.split("|"); const n = p[1], i = Number(p[2]); (m[n] = m[n] || [])[i] = p.slice(4).join("|");
  });
  return Object.keys(m).sort().map((n) => JSON.parse(m[n].join(""))).filter((j) => j.raw);
};
const partiel = (r) => /\r\nMA5\*BOITIER\*PARTIEL\r\n/.test(r);
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("  ✔ " + m); };

for (const mode of ["HTTPS", "UDP"]) {
  console.log(`== ${mode}`);
  const env = mode === "UDP" ? { ENVOI: "1" } : {};
  lancer("allege", env);
  const c1 = readFileSync(join(dossier, "console.txt"), "utf8");
  const r1 = mode === "UDP" ? relevesUdp(join(dossier, "udp.txt")) : releves(join(dossier, "envois.txt"));
  ok(r1.length === 7, `${r1.length} relevés en 70 min (1 complet + vente, porte ouverte, porte fermée, panne, température, vente)`);
  ok(!partiel(r1[0].raw) && r1.slice(1).every((r) => partiel(r.raw)), "le premier est complet, tous les suivants allégés");
  ok(r1.every((r) => { const a = P.parse(r.raw); return a.g85.ok === true && a.se.ok === true; }), "tous acceptés par Broodautomate (G85 et SE corrects)");
  ok(!/EA1\*|MA5\*ERROR|MA5\*POW/.test(r1[1].raw), "vente : aucune ligne du journal répétée");
  ok(/EA2\*EGS\*\*\*\*1/.test(r1[2].raw) && /EA2\*EGS\*\*\*\*0/.test(r1[3].raw) && !/E98/.test(r1[2].raw), "porte ouverte puis fermée : seulement la porte");
  ok(/EA1\*E45\*/.test(r1[4].raw) && /MA5\*ERROR\*\d+\*\d+\*45\*54/.test(r1[4].raw) && !/E98/.test(r1[4].raw), "nouvelle panne : seulement elle");
  ok(/MA5\*TEMPER\*\d+\*\d+\*\+61/.test(r1[5].raw), "température : envoyée quand elle bouge (4,6 → 6,1 °C)");
  ok(/\[Mémoire\] Vide/.test(c1), "au démarrage : mémoire vide annoncée");
  if (mode === "UDP") ok((c1.match(/Confirmé par Supabase \(UDP\)/g) || []).length >= 7, "chaque relevé confirmé par le serveur (UDP)");
  const memoire = readFileSync(join(dossier, "nvs_broodauto_mem.txt"), "utf8");
  ok(/^BA17;FAS000000001\|FASTER;/.test(memoire) && memoire.length < 4000, `mémoire permanente écrite (${memoire.length} caractères)`);
  // coupure de courant : 2e lancement, même dossier
  writeFileSync(join(dossier, "console_1.txt"), c1);
  lancer("allege_redemarrage", env);
  const c2 = readFileSync(join(dossier, "console.txt"), "utf8");
  const r2 = mode === "UDP" ? relevesUdp(join(dossier, "udp.txt")) : releves(join(dossier, "envois.txt"));
  ok(/\[Mémoire\] Retrouvée/.test(c2), "après la coupure : mémoire retrouvée");
  ok(r2.length === 2 && r2.every((r) => partiel(r.raw)), "après la coupure : relevés allégés, le journal n'est PAS renvoyé en entier");
  ok(!/EA1\*|MA5\*ERROR|MA5\*POW/.test(r2[0].raw), "premier relevé après la coupure : compteurs (et température), sans le journal");
}
// Boîtier déjà en service : on garde SON config.h (celui de la v1.6.2, sans les réglages de la v1.7). Il doit se compiler tel quel
// et le boîtier doit alléger ses relevés quand même (réglages de la v1.7 par défaut dans boitier.cpp).
{
  console.log("== Ancien config.h (v1.6.2, gardé tel quel : surveillance toutes les 30 s)");
  cpSync(join(ici, "sim/config_v162.h"), join(racine, "lilygo/broodautomate_lilygo/config.h"));
  lancer("allege");
  const c = readFileSync(join(dossier, "console.txt"), "utf8"), r = releves(join(dossier, "envois.txt"));
  ok(/Surveillance de la machine toutes les 30 s/.test(c), "le programme v1.7 se compile avec l'ancien config.h et garde ses réglages (30 s)");
  ok(r.length === 7 && !partiel(r[0].raw) && r.slice(1).every((x) => partiel(x.raw)), `${r.length} relevés : le premier complet, les suivants allégés (réglages v1.7 par défaut)`);
  ok(/\[Mémoire\] Vide/.test(c) && /^BA17;/.test(readFileSync(join(dossier, "nvs_broodauto_mem.txt"), "utf8")), "mémoire permanente utilisée");
}
console.log(`\n${n} vérifications du programme complet (simulateur) : OK`);
