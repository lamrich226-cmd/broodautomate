// Relevés INVENTÉS (format Power Lift, horloge arrêtée comme sur le terrain) et la suite de lectures utilisée par les essais
// des relevés allégés (v1.7) : lilygo/essais/test_allege.mjs et tests/v5370.mjs. Aucune donnée réelle.
//   import { scenario } from "./releves_inventes.mjs";  const { etapes, UTC0 } = scenario(BA.EvaDts);
export function scenario(P) {
  const copie = (o) => JSON.parse(JSON.stringify(o));
  // ---------- Machine INVENTÉE, au format d'une Power Lift (horloge arrêtée : toutes les dates pareilles, comme sur le terrain) ----------
  const D = "220414", H = "1512";
  function releve(e) {
    const corps = ["ST*001*0001", `ID1*${e.serie}* FASTER     *0089* *+120*`, "ID4*2*39", `ID5*${D}*${H}`];
    const nb = Object.values(e.ventes).reduce((a, x) => a + x, 0), val = nb * 300;
    corps.push(`VA1*${val}*${nb}*${val}*${nb}*0**0`, "CA1***", "TA2*0*0*0*0", `DA2*${e.carte * 300}*${e.carte}*${e.carte * 300}*${e.carte}`);
    for (const [s, n] of Object.entries(e.ventes)) corps.push(`PA1*${s}*300*****0`, `PA2*${n}*${n * 300}*${n}*${n * 300}`);
    for (const [s, n] of Object.entries(e.ventes)) corps.push(`LA1*0*${s}*300*${n}*${n}`);
    for (const ev of e.evenements) corps.push(`EA1*${ev.code}*${D}*${H}***+120`, `EA2*${ev.code}****${ev.actif}`);
    corps.push(`EA3*0*${D}*${H}**${D}*${H}***${e.lectures}*0`);
    for (const er of e.erreurs) corps.push(`MA5*ERROR*${D}*${H}*${er}`);
    corps.push("MA5*INDXPR*1*2*3");
    for (let i = 0; i < e.coupures; i++) corps.push(`MA5*POW OFF*${D}*${H}`, `MA5*POW ON*${D}*${H}`);
    for (const t of e.temps) corps.push(`MA5*TEMPER*${D}*${H}*+${t}`);
    const g = P.calculerG85(["DXS", ...corps].join("\r\n"));
    const lignes = [`DXS*${e.serie}*VA*V1/6*1`, ...corps, "G85*" + g];
    lignes.push(`SE*${lignes.length}*0001`, "DXE*1*1");
    return lignes.join("\r\n") + "\r\n";
  }
  const E = (code, actif) => ({ code, actif });
  let etat = {
    serie: "FAS000000001", ventes: { 11: 50, 15: 20, 19: 60 }, carte: 120, lectures: 100,
    evenements: [E("E98", 1), E("E98", 1), E("ECF_38", 1), E("EGS", 0), E("EGT", 1)],
    erreurs: ["98*240", "98*240", "16*38"], coupures: 3, temps: [52, 55, 51],
  };
  const UTC0 = 1793330340;
  // une étape = une lecture de la machine par le boîtier
  const etapes = [];
  const lecture = (change, o = {}) => { etat = copie(etat); etat.lectures++; if (change) change(etat); etapes.push({ texte: releve(etat), o, etat: copie(etat) }); };
  lecture(null);                                                                      // 1 : première lecture → complet
  lecture(null);                                                                      // 2 : rien de nouveau → rien
  lecture((e) => { e.ventes[11]++; e.carte++; });                                     // 3 : une vente → allégé, sans événement
  lecture((e) => { e.evenements[3].actif = 1; e.evenements[4].actif = 0; });         // 4 : porte ouverte
  lecture((e) => { e.evenements[3].actif = 0; e.evenements[4].actif = 1; });         // 5 : porte fermée
  lecture((e) => { e.evenements.splice(3, 0, E("E45", 1)); e.erreurs.push("45*54"); });   // 6 : nouvelle panne
  lecture((e) => { e.evenements.splice(3, 0, E("E45", 1)); e.erreurs.push("45*54"); });   // 7 : la même panne une 2e fois (même date figée)
  lecture((e) => { e.temps.push(56); });                                              // 8 : température +0,5 °C → rien
  lecture((e) => { e.temps.push(63); });                                              // 9 : température +1,2 °C → envoyée
  lecture((e) => { e.evenements.push(E("EIO", 1)); e.erreurs.push("93*0"); }, { perdu: 1 });   // 10 : envoi PERDU (pas de confirmation)
  lecture((e) => { e.ventes[15]++; });                                                // 11 : vente → la panne du 10 repart
  lecture((e) => { e.evenements.splice(2, 1); e.erreurs.splice(2, 1); });             // 12 : une vieille panne quitte le journal → complet
  lecture((e) => { e.ventes[19]++; e.carte++; }, { utc: UTC0 + 25 * 3600 });          // 13 : plus de 24 h → complet du jour
  lecture(null, { demande: 1, utc: UTC0 + 26 * 3600 });                               // 14 : « Lire maintenant » → complet
  lecture(null, { controle: 1, utc: UTC0 + 27 * 3600 });                              // 15 : relevé de contrôle → allégé + température
  lecture((e) => { e.coupures++; }, { utc: UTC0 + 28 * 3600 });                       // 16 : une coupure de plus → bloc des coupures
  lecture((e) => { e.ventes[11]++; e.evenements[1].actif = 0; }, { utc: UTC0 + 29 * 3600 });   // 17 : une panne terminée (actif 0)
  lecture((e) => { e.serie = "FAS000000002"; e.lectures = 5; }, { utc: UTC0 + 30 * 3600 });    // 18 : AUTRE machine → complet
  lecture(null, { oubli: 1, utc: UTC0 + 31 * 3600 });                                 // 19 : mémoire effacée (« oublie ») → complet

  return { etapes, UTC0, releve };
}
