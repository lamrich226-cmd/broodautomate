// ============================================================
// BROODAUTOMATE v5.39.4 — Textes (FR / NL / EN) : coupures de courant
// L'heure vient du boîtier (dernier signe de vie, redémarrage) : celle de la machine peut être fausse ou arrêtée.
// ============================================================
(function () {
  const D = BA.I18n.dicts;

  Object.assign(D.fr, {
    // journal de la machine (alerte « Coupure de courant enregistrée »)
    evd_power_log_n: "La machine a été sans courant de {off} à {on} (horloge de la machine).",
    evd_power_log_m: "La machine a été sans courant moins d'une minute, vers {off} (horloge de la machine).",
    evd_power_log_x: "La machine a noté une coupure de courant dans son journal, sans heure fiable : son horloge était arrêtée (elle indiquait {off}).",
    // alerte « Coupure de courant » (heures du boîtier)
    ev_POWER_CUT: "Coupure de courant", evd_POWER_CUT: "{txt}",
    ev_cut_both: "Le boîtier et la machine ont été sans courant. Dernier signe de vie : {dep} ; courant revenu à {ret}. Durée : {dur} au plus.",
    ev_cut_mach: "La machine a été coupée entre {dep} et {ret} ({dur} au plus). Le boîtier est resté allumé.",
    ev_cut_rel: "La machine a noté une coupure entre {dep} (message reçu juste avant) et {ret} (relevé qui la montre) : {dur} au plus.",
    ev_cut_prob: "Le boîtier a redémarré (la machine n'a noté aucune coupure de courant). Dernier signe de vie : {dep} ; redémarrage à {ret} ({dur} au plus).",
    ev_POWER_BOX: "Redémarrage du boîtier",
    ev_cut_long: "Le boîtier et la machine n'ont plus eu de courant (coupure probable, la machine n'a pas pu le confirmer). Dernier signe de vie : {dep} ; retour à {ret} ({dur} au plus).",
    ev_cut_nodep: "Le boîtier a redémarré le {ret} (la machine n'a noté aucune coupure de courant).",
    // détail d'un boîtier (Technique → Boîtiers 4G)
    bx_cut_head: "Coupures de courant et redémarrages",
    bx_cut_span: "{a} → {b} · {d} au plus",
    bx_cut_at: "redémarrage le {b}",
    bx_cut_k_both: "boîtier et machine sans courant",
    bx_cut_k_mach: "machine coupée, boîtier allumé",
    bx_cut_k_rel: "coupure notée par la machine (entre deux relevés)",
    bx_cut_k_prob: "redémarrage du boîtier (aucune coupure notée par la machine)",
    bx_cut_k_long: "coupure de courant probable (boîtier et machine sans courant, non confirmée par la machine)",
    bx_cut_k_box: "redémarrage du boîtier seul (pas de coupure de la machine)",
    bx_cut_k_wait: "redémarrage du boîtier (vérification de la machine en cours)",
    bx_cut_none: "Aucune coupure notée.",
    bx_cut_note: "Heures données par le boîtier : dernier signe de vie, puis retour. La coupure a eu lieu entre les deux."
  });

  Object.assign(D.nl, {
    evd_power_log_n: "De automaat was zonder stroom van {off} tot {on} (klok van de automaat).",
    evd_power_log_m: "De automaat was minder dan een minuut zonder stroom, rond {off} (klok van de automaat).",
    evd_power_log_x: "De automaat noteerde een stroomonderbreking in zijn logboek, zonder betrouwbaar uur: zijn klok stond stil (hij toonde {off}).",
    ev_POWER_CUT: "Stroomonderbreking", evd_POWER_CUT: "{txt}",
    ev_cut_both: "Het kastje en de automaat waren zonder stroom. Laatste teken van leven: {dep}; stroom terug om {ret}. Duur: hoogstens {dur}.",
    ev_cut_mach: "De automaat was uitgeschakeld tussen {dep} en {ret} (hoogstens {dur}). Het kastje bleef aan.",
    ev_cut_rel: "De automaat noteerde een onderbreking tussen {dep} (bericht net ervoor) en {ret} (uitlezing die ze toont): hoogstens {dur}.",
    ev_cut_prob: "Het kastje is herstart (de automaat heeft geen stroomonderbreking genoteerd). Laatste teken van leven: {dep}; herstart om {ret} (hoogstens {dur}).",
    ev_POWER_BOX: "Herstart van het kastje",
    ev_cut_long: "Het kastje en de automaat hadden geen stroom meer (waarschijnlijk een stroomonderbreking, de automaat kon het niet bevestigen). Laatste teken van leven: {dep}; terug om {ret} (hoogstens {dur}).",
    ev_cut_nodep: "Het kastje is herstart op {ret} (de automaat heeft geen stroomonderbreking genoteerd).",
    bx_cut_head: "Stroomonderbrekingen en herstarts",
    bx_cut_span: "{a} → {b} · hoogstens {d}",
    bx_cut_at: "herstart op {b}",
    bx_cut_k_both: "kastje en automaat zonder stroom",
    bx_cut_k_mach: "automaat uitgeschakeld, kastje aan",
    bx_cut_k_rel: "onderbreking genoteerd door de automaat (tussen twee uitlezingen)",
    bx_cut_k_prob: "kastje herstart (geen stroomonderbreking genoteerd door de automaat)",
    bx_cut_k_long: "waarschijnlijk een stroomonderbreking (kastje en automaat zonder stroom, niet bevestigd door de automaat)",
    bx_cut_k_box: "alleen het kastje herstart (geen onderbreking van de automaat)",
    bx_cut_k_wait: "kastje herstart (automaat wordt nog gecontroleerd)",
    bx_cut_none: "Geen onderbreking genoteerd.",
    bx_cut_note: "Uren gegeven door het kastje: laatste teken van leven, dan terug. De onderbreking lag daartussen."
  });

  Object.assign(D.en, {
    evd_power_log_n: "The machine had no power from {off} to {on} (machine clock).",
    evd_power_log_m: "The machine had no power for less than a minute, around {off} (machine clock).",
    evd_power_log_x: "The machine logged a power cut, with no reliable time: its clock had stopped (it showed {off}).",
    ev_POWER_CUT: "Power cut", evd_POWER_CUT: "{txt}",
    ev_cut_both: "The box and the machine had no power. Last sign of life: {dep}; power back at {ret}. Duration: {dur} at most.",
    ev_cut_mach: "The machine was off between {dep} and {ret} ({dur} at most). The box stayed on.",
    ev_cut_rel: "The machine recorded a power cut between {dep} (message received just before) and {ret} (read that shows it): {dur} at most.",
    ev_cut_prob: "The box restarted (the machine recorded no power cut). Last sign of life: {dep}; restart at {ret} ({dur} at most).",
    ev_POWER_BOX: "Box restart",
    ev_cut_long: "The box and the machine lost power (probable power cut, the machine could not confirm it). Last sign of life: {dep}; back at {ret} ({dur} at most).",
    ev_cut_nodep: "The box restarted on {ret} (the machine recorded no power cut).",
    bx_cut_head: "Power cuts and restarts",
    bx_cut_span: "{a} → {b} · {d} at most",
    bx_cut_at: "restart on {b}",
    bx_cut_k_both: "box and machine without power",
    bx_cut_k_mach: "machine off, box on",
    bx_cut_k_rel: "power cut recorded by the machine (between two reads)",
    bx_cut_k_prob: "box restarted (no power cut recorded by the machine)",
    bx_cut_k_long: "probable power cut (box and machine without power, not confirmed by the machine)",
    bx_cut_k_box: "box restarted on its own (no power cut at the machine)",
    bx_cut_k_wait: "box restarted (checking the machine)",
    bx_cut_none: "No power cut recorded.",
    bx_cut_note: "Times given by the box: last sign of life, then back. The cut happened in between."
  });
})();
