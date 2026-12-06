// Répétition de la v5.38 sur une copie des données (LECTURE SEULE) : ce que la v5.37 avait en mémoire, ce que la v5.38 lit,
// ce qu'elle écrit au premier envoi (découpage), et ce qu'un appareil neuf relit ensuite. Rend un petit rapport (nombres,
// oui/non), jamais les données. BA : BA.Store / BA.Model de la v5.38 (store.js + store-reel.js). rows : { main, hist, arch }.
export function repeter(BA, rows, maintenant) {
  const S = BA.Store, st = x => S._stable(x), clone = o => JSON.parse(JSON.stringify(o));
  const DAY = 86400000, J_MIN = maintenant - 62 * DAY;
  const main = rows.main.data, hist = rows.hist ? rows.hist.data : null, arch = rows.arch ? rows.arch.data : null;
  // 1) la mémoire de la v5.37 (son « assemble ») sur ces lignes
  const v537 = clone(main);
  if (hist && hist.days) {
    v537.daily = Object.assign({}, hist.days, v537.daily);
    const ids = new Set((v537.journal || []).map(e => e.i));
    v537.journal = (hist.jold || []).filter(e => !ids.has(e.i)).concat(v537.journal || []);
  }
  if (arch && Array.isArray(arch.its) && arch.its.length) v537.interventions = S._mergeIts(Array.isArray(v537.interventions) ? v537.interventions : [], arch.its);
  // 2) ce que la v5.38 lit sur les mêmes lignes
  const s1 = S._assemble(clone(main), clone(hist), clone(arch), null);
  const tri = (l, k) => (l || []).slice().sort((a, b) => (Number(a && a[k]) || 0) - (Number(b && b[k]) || 0));
  const lecture = {
    alertes: st(s1.events) === st(v537.events), journal: st(s1.journal) === st(v537.journal), ventes_par_jour: st(s1.daily) === st(v537.daily),
    remplir: st(s1.interventions) === st(v537.interventions), machines: st(s1.machines) === st(v537.machines)
  };
  // 3) premier envoi de la v5.38 : découpage (comme push : archives connues = celles de la base, aucune partie encore rangée)
  const s1b = clone(s1); s1b.now = maintenant;
  const sp = S._split(s1b, clone(arch), null);
  // 4) un appareil neuf relit tout (main + hist + arch + parties)
  const s2 = S._assemble(clone(sp.main), clone(sp.hist), clone(sp.arch), clone(sp.parts));
  const cles = Object.keys(s1b).filter(k => k !== "now");
  const differents = cles.filter(k => st(s2[k]) !== st(s1b[k]));
  // ventes par jour : jour par jour, machine par machine (v5.37 → appareil neuf v5.38)
  const jours = Object.keys(v537.daily || {}).sort();
  const joursDiff = jours.filter(d => st(v537.daily[d]) !== st((s2.daily || {})[d]));
  const somme = d => Object.values(d || {}).reduce((a, j) => a + Object.values(j || {}).reduce((b, m) => b + (Number(m && m.s) || 0), 0), 0);
  // journal : ce que la v5.37 gardait (62 jours, comme son propre découpage) = ce que relit l'appareil neuf
  const j537 = (v537.journal || []).filter(e => e.t >= J_MIN), jIds = new Set(j537.map(e => e.i));
  const j2 = s2.journal || [];
  const journalOk = j2.length === j537.length && j2.every(e => jIds.has(e.i)) && st(tri(j2, "i")) === st(tri(j537, "i"));
  // alertes
  const evOk = st(tri(s2.events, "id")) === st(tri(s1b.events, "id")) && (s2.events || []).map(e => e.id).join(",") === (s1b.events || []).map(e => e.id).join(",");
  // parties rangées
  const parts = sp.parts || {}, jId = Object.keys(parts).filter(k => /^j\d{4}-\d{2}-\d{2}$/.test(k));
  const dansJours = jId.reduce((a, k) => a + parts[k].e.length, 0);
  const bienRanges = jId.every(k => parts[k].e.every(e => k === "j" + BA.Model.dayKey(e.t)));
  const hpOk = Object.keys(parts).every(k => sp.main.hp[k] === parts[k].sig) && Object.keys(sp.main.hp).length === Object.keys(parts).length;
  // changements de « main » : une vente de plus (journal, compteur, stock) → changement appliqué = exactement la nouvelle version
  const a = JSON.parse(st(sp.main)), b = clone(a);
  b.seq = (b.seq || 0) + 3; b.journal = (b.journal || []).concat([{ t: maintenant, b: "sim", k: "sale", n: 1, s: 11, q: 1, i: 9e13 }]); b.applied = (b.applied || []).concat(9e13).slice(-300);
  const d = S._diffVal(a, b, 0) || {}, c = S._appliquer(a, d);
  const diffOk = st(c) === st(b) && S._empreinte(st(c)) === S._empreinte(st(b));
  const taille = o => JSON.stringify(o).length;
  return {
    lecture_v538_identique_v537: lecture,
    appareil_neuf_identique: { cles_differentes: differents, alertes: evOk, journal: journalOk, ventes_par_jour_toutes_identiques: joursDiff.length === 0, jours_differents: joursDiff.slice(0, 5) },
    ventes: { jours: jours.length, total_v537: somme(v537.daily), total_v538: somme(s2.daily) },
    journal: { v537_dans_hist: (hist && hist.jold || []).length, v537_dans_main: (main.journal || []).length, garde_62_jours: j537.length, relu: j2.length, ranges_par_jour: dansJours, jours: jId.length, dans_le_bon_jour: bienRanges, hist_jold_apres: sp.hist.jold.length },
    alertes: { total: (s1b.events || []).length, rangees: parts.evts ? parts.evts.evs.length : 0, dans_main: (sp.main.events || []).length },
    remplir: { total: (s1b.interventions || []).length, archives: (sp.arch.its || []).length },
    main_hp_ok: hpOk,
    tailles_octets: { main_avant: taille(main), hist_avant: hist ? taille(hist) : 0, main_apres: taille(sp.main), hist_apres: taille(sp.hist), evts: parts.evts ? taille(parts.evts) : 0, jours: jId.reduce((x, k) => x + taille(parts[k]), 0) },
    changement_une_vente: { exact: diffOk, octets: taille(d), main_entier: taille(a) }
  };
}
