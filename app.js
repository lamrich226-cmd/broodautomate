// Code de l'appli Broodautomate v5.38 (config.js, store.js, store-reel.js) pour la répétition — généré, ne pas modifier
const window = globalThis;
// ============================================================
// BROODAUTOMATE — Configuration (v5.2)
// Version 5 : toutes les fonctions de la version de test 4.8.1
// (Dashboard, lots datés, appli opérateur, Commander, Prévisions,
// Statistiques, Historique, FR/NL/EN), branchées sur les vraies
// machines : câble RS232 (EVA-DTS DDCMP, réglages inchangés) et
// Supabase (données partagées entre l'admin et l'opérateur).
// v5.1 : boîtiers 4G (LILYGO) qui lisent les machines à distance.
// v5.2 : bouton « Lire maintenant » des boîtiers 4G (lecture chaque heure + envois de la machine).
// ============================================================
// MODE RÉEL  : url + key remplies  → connexion Supabase (données en ligne)
// MODE LOCAL : mettre "REMPLACER_ICI" dans url ET key → données gardées dans ce navigateur
// La clé "publishable" peut être dans le code. NE JAMAIS y mettre
// la clé "secret" ni "service_role".
// ============================================================

const BA_CONFIG = {
  app: { name: "Broodautomate", version: "5.38.0" },
  currency: "EUR",
  // v5.38 : fuseau horaire des machines : les jours (ventes du jour, historique, prévisions) sont comptés à cette heure-là,
  // même si l'appareil qui lit les relevés est dans un autre pays
  timeZone: "Europe/Brussels",

  supabase: {
    url: "https://ujvihkryzjrawamekwpu.supabase.co",
    key: "sb_publishable_s6F8C6S_gDlh68L5BfJ47Q_coFMjWKI"
  },

  // Câble RS232 (valeurs par défaut ; chaque PC garde ses propres réglages
  // dans l'onglet « Connexion RS232 »)
  rs232: {
    vitesse: 9600,              // la même que dans la commande 90 de la machine
    intervalleMin: 15,          // lecture automatique (désactivée tant qu'elle n'est pas cochée)
    identifiantPc: "00000001",  // n° que le PC donne quand la machine demande « Who Are You »
    signaux: true               // DTR et RTS levés (sans effet avec un câble 3 fils 2-3-5)
  },

  // Copie des données sur cet appareil (sert aussi en mode local)
  storageKey: "broodautomate-v5",

  // Une machine est « en ligne » si elle a envoyé des données il y a moins de N minutes
  onlineMinutes: 45,
  // Erreur de la machine sans état « en cours / terminée » (erreurs FAS) : considérée réglée après N heures
  machineErrorHours: 6,
  // v5.25 : « Remplir » commencé puis jamais terminé ni annulé (appli fermée, téléphone éteint…) : il est clos tout seul
  // après N heures (ce qui a déjà été validé est gardé) ; sinon la machine restait notée « porte ouverte » sans fin
  interventionMaxHours: 4, interventionIdleHours: 1,

  // Réglages par défaut (modifiables dans l'onglet « Paramètres » de l'admin)
  defaults: {
    thrHours: 48,          // un lot devient « à retirer » après 48 h
    dayHour: 4,            // le « jour suivant » commence à 4 h : un pain gardé une fois (« encore bon »)
                           // devient invalide au jour suivant (retrait obligatoire à la tournée du lendemain)
    deliveryHour: 19,      // v5.33 : heure de récupération du pain chez le boulanger (19 h) : date proposée pour le pain chargé
                           // dans « Remplir » = la dernière fois qu'il était 19 h (tournée de nuit : la veille au soir)
    emptyPct: 0,           // machine « vide » (rouge) à 0 % de remplissage
    tempMin: 14,           // température normale (°C)
    tempMax: 18,
    purchase: {            // prix d'achat au boulanger, par pain (€)
      blanc: 1.00, gris: 1.05, complet: 1.15, maya: 1.30, sandwich: 1.60
    },
    salePrice: 2.50,       // prix de vente par défaut
    fixedMonthly: 150,     // frais fixes par machine et par mois (€) : emplacement, électricité, SIM…
    cardFeePct: 1.5,       // frais de paiement par carte (% du chiffre d'affaires)
    returnTargetPct: 5,    // objectif « zéro retour » : au maximum 5 % des pains mis reviennent (réglable dans Statistiques)

    // Prévisions (onglet « Prévisions & calendrier » et « Commander »)
    forecast: {
      weeks: 8,              // historique utilisé : 8 dernières semaines
      weighting: "recent",   // "recent" : les semaines récentes comptent plus ; "equal" : toutes pareil
      source: "auto",        // "auto" : profil de la machine si assez d'historique, sinon toutes les machines
      minWeeks: 4,           // historique minimum pour utiliser le profil de la machine
      excludeSpecial: true,  // ne pas compter les fériés / vacances dans le profil par jour
      excludeAnomalies: true,// ne pas compter les jours avec machine vide ou coupure
      anomalyHours: 3,       // … à partir de 3 h de vide ou de coupure dans la journée
      hourly: "typical",     // ventes dans la journée : "typical" (matin et soir) ou "flat" (uniforme)
      nextVisitHours: 24,    // prochain passage habituel : 24 h après celui-ci
      safetyPct: 15,         // marge de sécurité sur le besoin (chargement « selon le besoin »)
      manualWeeks: 8         // un réglage fait à la main reste valable 8 semaines (puis retour à l'historique)
    }
  },

  // Répartition typique des ventes dans la journée (poids par heure, 0 h → 23 h)
  hourlyTypical: [0.3, 0.2, 0.1, 0.1, 0.2, 1, 4, 9, 9, 6, 5, 5, 6, 5, 4, 4, 5, 8, 9, 7, 4, 2, 1, 0.5],

  productTypes: ["blanc", "gris", "complet", "maya", "sandwich"],

  // Vacances scolaires (dates officielles, à confirmer dans l'appli)
  // vl = enseignement flamand (onderwijs.vlaanderen.be) ; bxl = Fédération Wallonie-Bruxelles
  schoolHolidays: [
    { key: "autumn", region: "vl",  from: "2025-10-27", to: "2025-11-02" },
    { key: "winter", region: "vl",  from: "2025-12-22", to: "2026-01-04" },
    { key: "carnival", region: "vl", from: "2026-02-16", to: "2026-02-22" },
    { key: "spring", region: "vl",  from: "2026-04-06", to: "2026-04-19" },
    { key: "ascension_bridge", region: "vl", from: "2026-05-15", to: "2026-05-15" },
    { key: "summer", region: "vl",  from: "2026-07-01", to: "2026-08-31" },
    { key: "autumn", region: "vl",  from: "2026-11-02", to: "2026-11-08" },
    { key: "winter", region: "vl",  from: "2026-12-21", to: "2027-01-03" },
    { key: "carnival", region: "vl", from: "2027-02-08", to: "2027-02-14" },
    { key: "spring", region: "vl",  from: "2027-03-29", to: "2027-04-11" },
    { key: "ascension_bridge", region: "vl", from: "2027-05-07", to: "2027-05-07" },
    { key: "summer", region: "vl",  from: "2027-07-01", to: "2027-08-31" },

    { key: "autumn", region: "bxl", from: "2025-10-20", to: "2025-11-02" },
    { key: "winter", region: "bxl", from: "2025-12-22", to: "2026-01-04" },
    { key: "carnival", region: "bxl", from: "2026-02-16", to: "2026-03-01" },
    { key: "spring", region: "bxl", from: "2026-04-27", to: "2026-05-10" },
    { key: "summer", region: "bxl", from: "2026-07-04", to: "2026-08-23" },
    { key: "autumn", region: "bxl", from: "2026-10-19", to: "2026-11-02" },
    { key: "winter", region: "bxl", from: "2026-12-21", to: "2027-01-03" },
    { key: "carnival", region: "bxl", from: "2027-02-22", to: "2027-03-07" },
    { key: "spring", region: "bxl", from: "2027-04-26", to: "2027-05-09" }
  ],

  // Calendrier : jours fériés gardés en arrière (nom hérité de la version test, il n'y a plus de simulateur)
  simulator: { historyDays: 400 }
};
;
// ============================================================
// BROODAUTOMATE — Modèle des données (BA.Model) ; les données elles-mêmes : store-reel.js (BA.Store)
// - Les pains sont suivis par LOTS datés (date de livraison) :
//   le plus ancien est toujours vendu en premier (FIFO).
// ============================================================

window.BA = window.BA || {};

(function () {
  const C = BA_CONFIG;
  const H = 3600000, DAY = 86400000, MIN = 60000;
  const pad = n => String(n).padStart(2, "0");

  // v5.38 : les jours sont ceux de la BELGIQUE (C.timeZone, « Europe/Brussels »), quel que soit le fuseau de l'appareil qui
  // traite le relevé (avant : une vente faite à 00 h 30 en Belgique, traitée par un appareil au Portugal, comptait la veille).
  // Les fuseaux de Belgique changent d'heure à l'heure pile : la date est la même pendant toute une heure (mémoire par heure).
  const TZ = (C && C.timeZone) || "Europe/Brussels";
  let fmtJour = null;
  try { fmtJour = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }); fmtJour.formatToParts(new Date()); } catch (e) { fmtJour = null; }
  const memoJour = new Map();
  function dayKey(ms) {
    const n = Number(ms);
    if (fmtJour && isFinite(n)) {
      const h = Math.floor(n / 3600000);
      let k = memoJour.get(h);
      if (k === undefined) {
        const p = {};
        fmtJour.formatToParts(new Date(n)).forEach(x => { p[x.type] = x.value; });
        k = p.year + "-" + p.month + "-" + p.day;
        if (memoJour.size > 50000) memoJour.clear();
        memoJour.set(h, k);
      }
      return k;
    }
    const d = new Date(ms);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  // Heure habituelle où l'on a le pain neuf (récupéré chez le boulanger) : « hour » h du jour (moins n jours).
  // v5.33 : l'heure se règle dans Paramètres (settings.deliveryHour, voir Model.deliveryHour) ; avant : 6 h fixe.
  // Dernière fois qu'il était cette heure-là à cet instant (ex. 19 h : à 3 h du matin → la veille à 19 h)
  function lastDelivery(ms, hour) {
    const d = delivery6(ms, 0, hour);
    return d <= ms ? d : delivery6(ms, 1, hour);
  }
  function delivery6(ms, daysBack, hour) {
    const d = new Date(ms);
    d.setDate(d.getDate() - (daysBack || 0));
    d.setHours(hour == null ? 6 : hour, 0, 0, 0);
    return d.getTime();
  }
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  // Ajoute des heures « d'horloge » (10:00 + 24 h = 10:00 le lendemain, même au changement d'heure)
  function addHoursLocal(ms, h) { const d = new Date(ms); d.setHours(d.getHours() + h); return d.getTime(); }

  // ---------------- Catalogue des événements ----------------
  // cat : door, stock, fresh, temp, power, price, tech, business
  // L'opérateur voit tout sauf « business » (données commerciales).
  const EVENTS = {
    DOOR_OPEN:     { cat: "door",     level: "warn" },
    SEL_EMPTY:     { cat: "stock",    level: "warn" },    // plus créée depuis la v5.34.5 (les anciennes restent dans l'historique)
    TYPE_EMPTY:    { cat: "stock",    level: "warn" },    // v5.34.5 : plus aucun pain d'un type dans la machine
    MACHINE_EMPTY: { cat: "stock",    level: "err"  },
    OLD_BREAD:     { cat: "fresh",    level: "warn" },
    KEPT_BREAD:    { cat: "fresh",    level: "warn" },
    TEMP_HIGH:     { cat: "temp",     level: "err"  },
    TEMP_LOW:      { cat: "temp",     level: "warn" },
    POWER_CUT:     { cat: "power",    level: "err"  },
    PRICE_CHANGED: { cat: "price",    level: "info" },
    FAS_45:        { cat: "tech",     level: "err"  },
    FAS_33:        { cat: "tech",     level: "err"  },
    STOCK_UNKNOWN: { cat: "stock",    level: "err"  },
    STOCK_GAP:     { cat: "business", level: "warn" }
  };
  const OPERATOR_CATS = ["door", "stock", "fresh", "temp", "power", "price", "tech"];

  // Priorité d'affichage sur le Dashboard
  const RANK = { door: 0, power: 1, empty: 2, error: 3, remove: 4, low: 5, ok: 6, offline: 7 };

  // ================= MODÈLE =================
  const Model = {
    H, DAY, MIN, pad, dayKey, delivery6, lastDelivery, rnd, addHoursLocal, EVENTS, OPERATOR_CATS, RANK,

    // Frais fixes mensuels d'une machine : valeur propre à la machine, sinon valeur par défaut des paramètres
    fixedOf(s, m) { return m && m.fixed != null && isFinite(m.fixed) ? Number(m.fixed) : Number(s.settings.fixedMonthly) || 0; },
    qty(sel) { return sel.lots.reduce((a, l) => a + l.qty, 0); },
    // Trie les lots du plus ancien au plus récent et réunit sur une seule
    // ligne les lots qui ont la même date de livraison (même lot).
    sortLots(sel) {
      sel.lots.sort((a, b) => a.date - b.date || a.id - b.id);
      for (let i = sel.lots.length - 1; i > 0; i--) {
        const a = sel.lots[i - 1], b = sel.lots[i];
        if (Math.floor(a.date / MIN) === Math.floor(b.date / MIN) && !!a.kept === !!b.kept) {
          a.qty += b.qty;
          a.estimated = !!(a.estimated && b.estimated);
          if (b.kept && (!a.keptAt || (b.keptAt && b.keptAt < a.keptAt))) a.keptAt = b.keptAt;
          sel.lots.splice(i, 1);
        }
      }
      for (let i = sel.lots.length - 1; i >= 0; i--) if (sel.lots[i].qty <= 0) sel.lots.splice(i, 1);
    },

    // ---- Types de pain : types de base + types ajoutés par l'utilisateur ----
    // Dans les listes : un type ajouté à la main n'apparaît que s'il est encore utilisé par une sélection
    // (après la suppression de sa dernière sélection, il disparaît ; on le retrouve en réécrivant son nom).
    types(s) {
      const used = new Set();
      s.machines.forEach(m => m.sels.forEach(x => used.add(x.type)));
      return C.productTypes.concat((s.customTypes || []).map(x => x.id).filter(id => used.has(id)));
    },
    customName(s, id) { const c = (s.customTypes || []).find(x => x.id === id); return c ? c.name : null; },
    // Ajoute un type écrit à la main (ou retrouve le même nom) et renvoie son identifiant
    ensureType(s, name) {
      name = String(name || "").trim().slice(0, 40);
      if (!name) return null;
      const low = name.toLowerCase();
      s.customTypes = s.customTypes || [];
      // le nom d'un type de base (« Pain blanc ») renvoie ce type, pas un doublon
      const base = C.productTypes.find(ty => [ty, ...["fr", "nl", "en"].map(l => ((BA.I18n.dicts[l] || {})["prod_" + ty] || ""))].some(x => x.toLowerCase() === low));
      if (base) return base;
      const ex = s.customTypes.find(x => x.name.toLowerCase() === low);
      const id = ex ? ex.id : "c" + (s.seq++);
      if (!ex) s.customTypes.push({ id, name });
      const p = s.settings.purchase;
      if (p[id] == null) {
        const vals = Object.values(p).filter(v => isFinite(v));
        p[id] = vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) / vals.length * 100) / 100 : 1;
      }
      return id;
    },

    // Ventes moyennes par jour d'une machine (7 derniers jours complets)
    dailyRate(s, num) {
      let sum = 0, n = 0;
      for (let d = 1; d <= 7; d++) {
        const r = (s.daily[dayKey(s.now - d * DAY)] || {})[num];
        if (r) { sum += r.s; n++; }
      }
      return n ? sum / n : 0;
    },
    machine(s, num) { return s.machines.find(m => m.num === Number(num)); },
    sel(m, n) { return m.sels.find(x => x.n === Number(n)); },

    isOld(s, lot) { return !lot.kept && (s.now - lot.date) > s.settings.thrHours * H; },

    // ---- Règle « gardé une seule fois » ----
    // Un pain trop vieux encore bon peut être gardé UNE fois (lot.kept ; lot.keptAt = quand).
    // Il reste valable jusqu'à la COMMANDE SUIVANTE : une commande envoyée depuis l'onglet Commander
    // après lot.keptAt, ou au plus tard l'heure habituelle de la commande (paramètre, 15 h) qui suit.
    // En pratique : gardé pendant la tournée du soir → invalide le lendemain, après la commande.
    // Ensuite il est INVALIDE : au passage, il doit être retiré obligatoirement (pas de 2e fois).
    // Pendant la même tournée (annuler puis relancer « Remplir »), l'opérateur peut encore choisir.
    // Heure à laquelle commence le « jour suivant » (4 h par défaut)
    dayHour(s) {
      const v = s.settings.dayHour, h = Math.round(Number(v));
      return v != null && v !== "" && isFinite(h) && h >= 0 && h <= 23 ? h : 4;
    },
    // v5.33 : heure de récupération du pain (date proposée pour le pain chargé dans « Remplir »), Paramètres
    deliveryHour(s) {
      const v = s && s.settings ? s.settings.deliveryHour : null, h = Math.round(Number(v));
      if (v != null && v !== "" && isFinite(h) && h >= 0 && h <= 23) return h;
      const d = Math.round(Number(C.defaults.deliveryHour));
      return isFinite(d) && d >= 0 && d <= 23 ? d : 6;
    },
    // Prochain changement de jour après ms
    nextDayAt(s, ms) {
      const d = new Date(ms);
      d.setHours(Model.dayHour(s), 0, 0, 0);
      if (d.getTime() <= ms) d.setDate(d.getDate() + 1);
      return d.getTime();
    },
    // Moment où un pain gardé une fois devient invalide : le jour suivant (un seul passage de sursis)
    invalidAt(s, lot) {
      if (!lot.kept) return null;
      return Model.nextDayAt(s, lot.keptAt || s.now);
    },

    isMandatory(s, lot) { return !!lot.kept && s.now >= Model.invalidAt(s, lot); },

    // Lot dans la liste « à retirer » (étape 2 de « Remplir ») : un pain gardé une fois y est toujours
    // (obligatoire s'il est invalide ; sinon, même tournée, l'opérateur peut encore choisir) ;
    // les autres : date limite de la mission, sinon seuil
    mustRemove(s, lot, mission) {
      if (lot.kept) return true;
      if (mission && mission.removeBefore) return lot.date < mission.removeBefore;
      return Model.isOld(s, lot);
    },

    // opts.stock (v5.19) : état d'après le stock seulement, même si la machine est hors ligne
    stats(s, m, opts) {
      let total = 0, cap = 0, emptySels = 0, toRemove = 0, mandatory = 0, keptOnce = 0, oldest = null;
      m.sels.forEach(sel => {
        const q = Model.qty(sel);
        total += q; cap += sel.cap;
        if (q === 0) emptySels++;
        sel.lots.forEach(l => {
          if (l.kept) {
            if (Model.isMandatory(s, l)) { toRemove += l.qty; mandatory += l.qty; }   // invalide : à retirer obligatoirement
            else keptOnce += l.qty;                                                    // gardé une fois : valable jusqu'au jour suivant
          } else if (Model.isOld(s, l)) toRemove += l.qty;
          if (oldest === null || l.date < oldest) oldest = l.date;
        });
      });
      const pct = cap ? Math.round(total / cap * 100) : 0;
      // v5.38 : une alerte archivée ou mise à la corbeille ne met plus la machine en « erreur » (avant : machine en erreur
      // sans alerte visible à régler — le 04/12)
      const techActive = s.events.some(e => e.num === m.num && !e.resolved && !e.archived && !e.deleted && (e.cat === "tech" || e.cat === "temp"));
      let st = "ok";
      if (!m.online && !(opts && opts.stock)) st = "offline";
      else if (m.door) st = "door";
      else if (m.power) st = "power";
      else if (pct <= s.settings.emptyPct) st = "empty";
      else if (techActive) st = "error";
      else if (toRemove > 0) st = "remove";
      // v5.34.5 : une sélection vide n'est pas un problème tant qu'une autre sélection du même pain en a encore ;
      // « low » = un TYPE de pain manque (toutes ses sélections à 0). Machine entièrement vide : état « empty » plus haut.
      const typesOut = total > 0 ? Model.typesOut(m).map(x => x.type) : [];
      if (st === "ok" && typesOut.length) st = "low";
      return { total, cap, pct, emptySels, typesOut, toRemove, mandatory, keptOnce, oldest, st };
    },

    // ---- v5.34.5 : rupture d'un type de pain ----
    // Types de la machine dont TOUTES les sélections sont à 0 : [{ type, sels: [numéros] }], dans l'ordre des sélections
    typesOut(m) {
      const par = new Map();
      m.sels.forEach(sel => {
        const p = par.get(sel.type) || { type: sel.type, q: 0, sels: [] };
        p.q += Model.qty(sel); p.sels.push(sel.n);
        par.set(sel.type, p);
      });
      return [...par.values()].filter(p => p.q === 0).map(p => ({ type: p.type, sels: p.sels }));
    },
    // Sélections dont le stock est à vérifier : une vente est arrivée alors que l'appli les croyait vides (alerte STOCK_UNKNOWN ouverte)
    unknownSels(s, m) {
      const out = new Set();
      s.events.forEach(e => { if (e.num === m.num && e.code === "STOCK_UNKNOWN" && !e.resolved && e.data && Array.isArray(e.data.sels)) e.data.sels.forEach(n => out.add(n)); });
      return out;
    },
    // « Machine X : plus de pain gris » pour chaque type de `types` dont toutes les sélections sont à 0.
    // Rien si la machine est entièrement vide (l'alerte « Machine vide » suffit) ni pour un type dont le stock est à vérifier
    // (la machine vient d'en vendre : l'appli se trompe, l'alerte « stock inconnu » prend le relais).
    typeAlerts(s, m, types) {
      if (!m.sels.length || m.sels.every(x => Model.qty(x) === 0)) return;
      const doute = Model.unknownSels(s, m);
      [...new Set(types || [])].forEach(type => {
        const sels = m.sels.filter(x => x.type === type);
        if (!sels.length || sels.some(x => Model.qty(x) > 0) || sels.some(x => doute.has(x.n))) return;
        const ns = sels.map(x => x.n);
        const ev = Model.addEvent(s, m.num, "TYPE_EMPTY", { type, sels: ns, key: "t" + type });
        if (JSON.stringify(ev.data.sels) !== JSON.stringify(ns)) ev.data = Object.assign({}, ev.data, { sels: ns });   // alerte déjà ouverte : sélections à jour
      });
    },
    // Après un changement du stock (vente, retrait…) : « Machine vide » si plus rien, sinon les ruptures des types concernés.
    // (v5.34.5 : remplace l'alerte « Sélection N vide », trop fréquente quand un même pain est dans plusieurs sélections)
    stockAlerts(s, m, types) {
      if (!m.sels.length) return;
      if (m.sels.every(x => Model.qty(x) === 0)) { Model.addEvent(s, m.num, "MACHINE_EMPTY", {}); return; }
      Model.typeAlerts(s, m, types);
    },

    // Plus ancien lot (date + quantité) d'une sélection
    oldestLot(sel) {
      if (!sel.lots.length) return null;
      Model.sortLots(sel);
      return sel.lots[0];
    },

    addDaily(s, at, num, add) {
      const k = dayKey(at);
      const day = s.daily[k] || (s.daily[k] = {});
      const r = day[num] || (day[num] = { s: 0, r: 0, l: 0, x: 0, c: 0 });
      for (const f in add) r[f] = Math.round(((r[f] || 0) + add[f]) * 100) / 100;      // v5.13 : champs nouveaux (rc, sc) acceptés
    },

    // Ventes par type de pain (pour les profils par type) : r.y = { blanc: 7, gris: 2, ... }
    addType(s, at, num, type, n) {
      const r = (s.daily[dayKey(at)] || {})[num]; if (!r) return;
      r.y = r.y || {}; r.y[type] = (r.y[type] || 0) + (n || 1);
    },

    addEvent(s, num, code, data) {
      data = data || {};
      const def = EVENTS[code];
      const key = data.key != null ? data.key : (data.sel != null ? "s" + data.sel : "");
      const exists = s.events.find(e => e.num === num && e.code === code && !e.resolved && e.key === key);
      if (exists) return exists;
      const e = {
        id: s.seq++, t: s.now, num, code, cat: def.cat, level: def.level,
        key, data, resolved: false, resolvedAt: null, archived: false
      };
      s.events.unshift(e);
      Model.trimEvents(s);
      return e;
    },

    resolveEvents(s, num, code, filter) {
      s.events.forEach(e => {
        if (e.num === num && e.code === code && !e.resolved && (!filter || filter(e))) {
          e.resolved = true; e.resolvedAt = s.now;
        }
      });
    },

    trimEvents(s) {
      if (s.events.length <= 400) return;
      // on supprime d'abord les plus anciennes alertes archivées / résolues
      for (let i = s.events.length - 1; i >= 0 && s.events.length > 400; i--) {
        if (s.events[i].archived || s.events[i].resolved) s.events.splice(i, 1);
      }
      if (s.events.length > 400) s.events.length = 400;
    },

    // ---- Journal (historique) : chaque mouvement avec la date et l'heure exactes ----
    // k : sale (vente) · rm (retrait) · load (chargement) · inv (écart d'inventaire) · keep (encore bon)
    //     date (date du lot changée) · mv (pain déplacé d'une sélection à l'autre : s → s2) · seladd / seldel (sélection ajoutée / supprimée)
    // n machine · s sélection · y type de pain · q quantité · p prix · l date du lot · l2 nouvelle date
    // r raison · x note · b qui (sim = distributeur, admin, op = opérateur) · it / st : intervention et étape · i : numéro
    who() { return (BA.Shell && BA.Shell.ctx && BA.Shell.ctx.role) || "admin"; },
    log(s, e) {
      const o = Object.assign({ t: s.now, b: Model.who() }, e, { i: s.seq++ });
      Object.keys(o).forEach(k => { if (o[k] == null || o[k] === "") delete o[k]; });
      (s.journal || (s.journal = [])).push(o);
      return o;
    },

    // ---- Une vente : le pain le plus ancien de la sélection part en premier ----
    sellOne(s, m, at) {
      if (!m.online || m.door || m.power) return false;
      const avail = m.sels.filter(x => Model.qty(x) > 0);
      if (!avail.length) return false;
      const sel = avail[Math.floor(Math.random() * avail.length)];
      Model.sortLots(sel);
      const lot = sel.lots[0];
      lot.qty--;
      const lotDate = lot.date;
      if (lot.qty <= 0) sel.lots.shift();
      Model.log(s, { t: at, k: "sale", n: m.num, s: sel.n, y: sel.type, q: 1, p: sel.price, l: lotDate, b: "sim" });
      Model.addDaily(s, at, m.num, { s: 1, r: sel.price });
      Model.addType(s, at, m.num, sel.type, 1);
      m.lastSale = at;
      Model.stockAlerts(s, m, Model.qty(sel) === 0 ? [sel.type] : []);
      return true;
    },

    openMission(s, num) {
      return s.missions.find(x => x.num === num && x.status === "open") || null;
    },

    // Liste des pains à retirer pour une machine (étape 2)
    // mandatory : gardé une fois et invalide (à retirer obligatoirement) ;
    // kept sans mandatory : gardé une fois pendant cette tournée (l'opérateur peut encore choisir)
    removalList(s, m, mission) {
      const out = [];
      m.sels.forEach(sel => {
        Model.sortLots(sel);
        sel.lots.forEach(l => {
          if (l.qty > 0 && Model.mustRemove(s, l, mission)) {
            const mandatory = Model.isMandatory(s, l);
            out.push({ sel: sel.n, type: sel.type, lotId: l.id, date: l.date, qty: l.qty, mandatory, kept: !!l.kept,
              keptAt: l.keptAt || null, until: l.kept && !mandatory ? Model.invalidAt(s, l) : null });
          }
        });
      });
      return out;
    },

    // Retire n pains d'une sélection en commençant par les plus anciens
    takeOldest(sel, n) {
      Model.sortLots(sel);
      let left = n;
      while (left > 0 && sel.lots.length) {
        const l = sel.lots[0];
        const k = Math.min(l.qty, left);
        l.qty -= k; left -= k;
        if (l.qty <= 0) sel.lots.shift();
      }
      return n - left;
    },

    avgPurchase(s, m) {
      const p = s.settings.purchase;
      const caps = m.sels.reduce((a, x) => a + x.cap, 0);
      return m.sels.reduce((a, x) => a + (p[x.type] || 0) * x.cap, 0) / (caps || 1);
    },

    // Calcule les besoins de réapprovisionnement (onglet Commander), dans cet ordre :
    // 1. stock actuel, lot par lot ;
    // 2. on retire les ventes prévues jusqu'au passage (profil du jour × calendrier, confirmés
    //    par l'admin), en commençant par le lot le plus ancien ;
    // 3. sur ce qui reste, on compte « à retirer » les lots trop vieux À L'HEURE DU PASSAGE
    //    (livrés avant « passage − seuil », ou avant la date choisie par l'admin) ;
    // 4. place libre (« remplir à fond ») = capacité − stock estimé au passage + à retirer ;
    // 5. à charger, SELON LE BESOIN (par défaut) : ventes prévues entre ce passage et le suivant
    //    (part de la sélection) + marge de sécurité − pains qui restent, sans dépasser la place libre ;
    //    ou « remplir à fond » (choix de l'admin, pour toutes les machines ou machine par machine) ;
    // 6. à commander = total à charger (+ marge de la commande).
    // En plus : « capacité insuffisante » (jours forts) et « vide avant le passage » (ventes perdues).
    orderPlan(s, opts) {
      const FC = BA.Forecast;
      const ctx = opts.ctx || FC.context(s);
      const passage = Math.max(s.now, opts.passageAt || s.now);
      const next = Math.max(passage + H, opts.nextAt || addHoursLocal(passage, ctx.F.nextVisitHours || 24));
      const hours = (passage - s.now) / H;
      const removeBefore = opts.withRemoval
        ? (opts.removeBefore != null ? opts.removeBefore : passage - s.settings.thrHours * H)
        : null;
      // le pain neuf est daté de la dernière heure de récupération avant le passage (Paramètres) et devient « à retirer » après le seuil
      const delivery = lastDelivery(passage, Model.deliveryHour(s));
      const coverEnd = Math.min(next, delivery + s.settings.thrHours * H);
      const safety = Math.max(0, Number(ctx.F.safetyPct) || 0) / 100;
      const loadMode = opts.loadMode === "full" ? "full" : "need";
      const loadAdj = opts.loadAdj || {};
      const perMachine = [], perType = {};
      const T = type => perType[type] || (perType[type] = { type, cap: 0, stock: 0, forecast: 0, after: 0, remove: 0, mandatory: 0, order: 0, full: 0 });
      Model.types(s).forEach(T);
      s.machines.forEach(m => {
        const p = ctx.prof[m.num] || { base: 0 };
        const machineSales = opts.salesFn ? opts.salesFn(m, s.now, passage) : FC.salesBetween(ctx, m, s.now, passage);
        const normalSales = opts.salesFn ? machineSales : FC.salesBetween(ctx, m, s.now, passage, true);
        const cover = opts.coverFn ? opts.coverFn(m, passage, coverEnd) : FC.salesBetween(ctx, m, passage, coverEnd);
        const totCap = m.sels.reduce((a, x) => a + x.cap, 0) || 1;
        // Ventes prévues de la machine (arrondies), réparties entre les sélections selon la part de
        // chaque type de pain (historique ou profil réglé à la main), puis selon la capacité
        // (méthode des plus forts restes), sans dépasser le stock.
        const share = {};
        const selW = FC.selShares(ctx, m);
        const total = Math.round(machineSales);
        const parts = m.sels.map(sel => { const raw = total * selW[sel.n]; return { sel, raw, n: Math.floor(raw) }; });
        let restN = total - parts.reduce((a, x) => a + x.n, 0);
        parts.slice().sort((a, b) => (b.raw - b.n) - (a.raw - a.n)).forEach(x => { if (restN > 0) { x.n++; restN--; } });
        parts.forEach(x => { share[x.sel.n] = x.n; });
        const lines = m.sels.map(sel => {
          Model.sortLots(sel);
          const q = Model.qty(sel);
          const forecast = Math.min(q, share[sel.n] || 0);
          let left = forecast;
          const after = [];
          sel.lots.forEach(l => {
            const k = Math.min(l.qty, left);
            left -= k;
            if (l.qty - k > 0) after.push({ date: l.date, qty: l.qty - k, kept: l.kept });
          });
          const qAfter = after.reduce((a, l) => a + l.qty, 0);
          // pains gardés une fois et pas vendus d'ici le passage : cette commande est la « commande suivante »,
          // ils seront donc invalides au passage → toujours à retirer (même sans retrait demandé)
          const mand = after.filter(l => l.kept).reduce((a, l) => a + l.qty, 0);
          const rem = mand + (removeBefore == null ? 0 : after.filter(l => !l.kept && l.date < removeBefore).reduce((a, l) => a + l.qty, 0));
          const full = Math.max(0, sel.cap - (qAfter - rem));
          return { sel: sel.n, type: sel.type, cap: sel.cap, qty: q, forecast, after: qAfter, remove: rem, mandatory: mand, full, load: full };
        });
        const sum = f => lines.reduce((a, x) => a + x[f], 0);
        const full = sum("full"), keep = sum("after") - sum("remove");
        // Charge SELON LE BESOIN, sélection par sélection : ventes prévues entre ce passage et le suivant
        // (part de la sélection) + marge de sécurité − pains qui restent valables, sans dépasser la place libre.
        // Une sélection qui serait vide reçoit au moins 1 pain (si des ventes sont prévues).
        const perSel = {};
        lines.forEach(l => {
          const keepSel = l.after - l.remove;
          l.cover = cover * (selW[l.sel] || 0);
          let v = Math.max(0, Math.min(l.full, Math.ceil(l.cover * (1 + safety) - 1e-6) - keepSel));
          if (v === 0 && keepSel <= 0 && l.full > 0 && cover > 0) v = 1;
          perSel[l.sel] = l.need = v;
        });
        const need = Object.values(perSel).reduce((a, v) => a + v, 0);
        // Conseils de l'assistant pour cette machine
        const advice = [];
        if (need < full) advice.push({ kind: "less", advised: need, full, cover, keep, perSel, waste: Math.max(0, Math.round(full + keep - cover)) });
        if (cover > totCap) advice.push({ kind: "short", cover, cap: totCap });
        // Jour de grosse vente : la machine sera vide AVANT le passage (ventes perdues)
        const stockNow = sum("qty");
        if (!opts.salesFn && machineSales >= stockNow + 1 && passage > s.now) {
          let lo = s.now, hi = passage;
          for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (FC.salesBetween(ctx, m, s.now, mid) >= stockNow) hi = mid; else lo = mid; }
          advice.push({ kind: "empty", at: hi, lost: Math.round(machineSales - stockNow), stock: stockNow });
        }
        // Charge retenue : « selon le besoin » (par défaut) ou « remplir à fond », pour toutes les machines
        // (opts.loadMode) ou pour une machine (loadAdj[num] = "need" / "full") ; ou des quantités
        // choisies à la main (par sélection, ou un total réparti).
        const adj = loadAdj[m.num];
        const mode = adj === "full" || adj === "need" ? adj : adj != null ? "manual" : loadMode;
        if (mode === "need") lines.forEach(l => { l.load = l.need; });
        else if (mode === "full") lines.forEach(l => { l.load = l.full; });
        else if (typeof adj === "object") {
          lines.forEach(l => { l.load = Math.max(0, Math.min(l.full, adj[l.sel] != null ? Math.round(adj[l.sel]) : l.full)); });
        } else {
          const target = Math.max(0, Math.min(full, Math.round(adj)));
          const ps = lines.map(l => { const raw = full ? target * l.full / full : 0; return { l, raw, n: Math.floor(raw) }; });
          let rest = target - ps.reduce((a, x) => a + x.n, 0);
          ps.slice().sort((a, b) => (b.raw - b.n) - (a.raw - a.n)).forEach(x => { if (rest > 0 && x.n < x.l.full) { x.n++; rest--; } });
          ps.forEach(x => { x.l.load = x.n; });
        }
        const loadTot = sum("load");
        lines.forEach(l => {
          const t = T(l.type);
          t.cap += l.cap; t.stock += l.qty; t.forecast += l.forecast; t.after += l.after; t.remove += l.remove; t.mandatory += l.mandatory; t.order += l.load; t.full += l.full;
        });
        perMachine.push({
          num: m.num, street: m.street, city: m.city, rate: p.base, base: p.base, lines,
          effect: normalSales > 0 ? machineSales / normalSales - 1 : 0,
          forecast: sum("forecast"), remove: sum("remove"), mandatory: sum("mandatory"), load: loadTot, full, need, cover, mode, adjusted: loadTot < full, advice
        });
      });
      const margin = Math.max(0, Number(opts.marginPct) || 0) / 100;
      Object.values(perType).forEach(t => { t.orderWithMargin = Math.ceil(t.order * (1 + margin)); });
      return { perMachine, perType: Object.values(perType).filter(t => t.cap > 0), passage, hours, removeBefore, next, coverEnd, delivery, loadMode, safetyPct: Math.round(safety * 100) };
    }
  };

  // (v5.25 : l'ancien stockage de la version test — simulateur, données de départ inventées, stockage dans le
  //  navigateur — a été retiré : il n'était plus jamais utilisé, BA.Store vient de store-reel.js. Il écoutait
  //  encore chaque écriture des autres onglets et relisait pour rien toute la copie des données.)

  BA.Model = Model;
})();
;
// ============================================================
// BROODAUTOMATE v5 — Données partagées réelles (BA.Store)
// Remplace le stockage de la version test : store.js garde le
// modèle (BA.Model : lots datés FIFO, alertes, commande…), ce
// fichier garde les données.
//
// - Toutes les données (machines, lots, ventes, alertes, missions,
//   calendrier, réglages…) forment un seul « document », comme dans
//   la version test.
// - MODE RÉEL : le document est dans Supabase, table « ba_state »
//   (ligne « main » = le présent, ligne « hist » = les jours passés),
//   partagé par l'admin et l'appli opérateur (PC, téléphone).
//   Chaque modification est faite tout de suite sur cet appareil puis
//   envoyée. Si un autre appareil a écrit entre-temps, la modification
//   est refaite sur la version la plus récente : rien n'est perdu.
//   Une copie reste sur l'appareil (réseau coupé : on continue, et
//   tout part dès que le réseau revient).
// - MODE LOCAL (Supabase non configuré) : le document reste dans ce
//   navigateur (comme la version test).
// - Premier démarrage : les machines, produits et ventes de la v3
//   (tables machines / products / sales) sont repris automatiquement.
// - v5.25 : (1) chaque action (Remplir, retrait, prix…) est gardée sur l'appareil avec son nom et ses
//   valeurs tant qu'elle n'est pas envoyée : appli fermée sans réseau, elle est refaite au démarrage
//   suivant, même si un autre appareil a écrit entre-temps (avant : copie mise de côté, rien d'envoyé) ;
//   (2) la copie de l'appareil garde l'historique (gros) dans IndexedDB, réécrit seulement quand il
//   change : plus de limite de 5 Mo du navigateur, et chaque modification écrit beaucoup moins.
// - v5.36.3 : les Remplir terminés depuis plus de 7 jours sont rangés dans une 3e ligne, « arch » (archives),
//   écrite seulement quand elle change et avec contrôle de version (un appareil en retard ne peut pas l'écraser).
//   Dans « main » restent les Remplir en cours, ceux des 7 derniers jours et le dernier de chaque machine (le
//   serveur s'en sert pour les alertes de rupture). En mémoire, l'appli remet tout ensemble : à l'écran rien ne
//   change. Un appareil resté sur une version plus ancienne ne lit ni n'écrit « arch » : il ne voit que les Remplir
//   de « main » jusqu'à son rechargement, sans rien abîmer.
// - v5.38 : (1) les alertes réglées (ou archivées, ou à la corbeille) depuis plus de 2 jours sont rangées dans la ligne
//   « evts » ; (2) le journal (chaque mouvement avec son heure exacte) est rangé par jour, une ligne « jAAAA-MM-JJ » par
//   jour (heure belge) : 62 jours gardés sans plafond de 20 000 lignes, et seuls les jours qui changent sont relus ;
//   (3) « main » garde la signature de chaque partie rangée (main.hp) ; chaque partie est écrite avec contrôle de version et,
//   si deux appareils l'écrivent en même temps, les deux versions sont réunies élément par élément (ajouts, changements et
//   suppressions des deux côtés gardés). En mémoire, l'appli remet tout ensemble : à l'écran rien ne change. Un appareil
//   resté sur une ancienne version ne voit que ce qui est dans « main » jusqu'à son rechargement, sans rien abîmer (ce qu'il
//   range encore dans « hist » est repris par la v5.38).
// ============================================================

window.BA = window.BA || {};

(function () {
  const C = BA_CONFIG, M = BA.Model;
  const DAY = M.DAY;
  const LKEY = C.storageKey;                       // copie sur cet appareil
  const LOCAL_DB = LKEY + "-local";                // base du mode local
  const CLOUD = !!(BA.DB && BA.DB.isReady && BA.DB.isReady());

  // ---------------- Outils ----------------
  const lsGet = k => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn("Stockage impossible (" + k + ") :", e.message); return false; } };
  const clone = o => JSON.parse(JSON.stringify(o));
  // v5.25 : grande copie sur l'appareil (historique des jours passés) : IndexedDB (pas de limite de 5 Mo) ;
  // en mode démo, ou si IndexedDB est indisponible : le stockage habituel (localStorage)
  const IDB = (() => {
    const NAME = LKEY + "-copie", STORE = "kv";
    let dbp = null;
    const can = () => !window.BA_DEMO && typeof indexedDB !== "undefined";
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open(NAME, 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore(STORE); } catch (e) { /* déjà là */ } };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error("IndexedDB bloqué"));
      } catch (e) { rej(e); }
    }));
    return {
      async get(k) {
        if (!can()) return lsGet(LKEY + "-" + k);
        try {
          const db = await open();
          return await new Promise((res, rej) => { const r = db.transaction(STORE, "readonly").objectStore(STORE).get(k); r.onsuccess = () => res(r.result == null ? null : r.result); r.onerror = () => rej(r.error); });
        } catch (e) { return lsGet(LKEY + "-" + k); }
      },
      async set(k, v) {
        if (!can()) return lsSet(LKEY + "-" + k, v);
        try {
          const db = await open();
          await new Promise((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
          return true;
        } catch (e) { return lsSet(LKEY + "-" + k, v); }
      },
      // v5.38 : une clé (partie rangée qui n'existe plus)
      async del(k) {
        if (!can()) { try { localStorage.removeItem(LKEY + "-" + k); } catch (e) { /* rien */ } return; }
        try { const db = await open(); await new Promise((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }
        catch (e) { /* rien */ }
      },
      // v5.38 : tout effacer (déconnexion)
      async clear() {
        try { if (can()) { const db = await open(); await new Promise((res, rej) => { const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).clear(); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); } }
        catch (e) { /* rien à effacer */ }
      }
    };
  })();
  // JSON avec les clés triées : la base (jsonb) peut changer l'ordre des clés
  function stable(v) {
    if (v === null || typeof v !== "object") return v === undefined ? "null" : JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(x => (x === undefined || typeof x === "function") ? "null" : stable(x)).join(",") + "]";
    return "{" + Object.keys(v).filter(k => v[k] !== undefined && typeof v[k] !== "function").sort()
      .map(k => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
  }

  // ---------------- v5.38 : changements de « main » d'une version à la suivante ----------------
  // Celui qui écrit « main » écrit aussi ce qui a changé (table ba_main_diffs) ; les autres appareils ne téléchargent que
  // ces changements, les appliquent à leur copie exacte de la version précédente, et vérifient l'empreinte du résultat :
  // si elle ne correspond pas exactement (ou s'il manque une version), ils relisent tout « main », comme avant.
  // Patch : { "=": valeur } remplacer ; { o: { clé: patch }, x: [clés retirées] } objet ; { k: champ, n: ordre, o: { clé: patch } }
  // liste d'éléments repérés par un champ unique (id, i, num), ou de valeurs uniques (k = "" : la valeur est sa propre clé).
  const DIFF_PROF = 6, DIFF_MAX = 30;
  const estObj = x => x !== null && typeof x === "object" && !Array.isArray(x);
  const clesDe = o => Object.keys(o).filter(k => o[k] !== undefined && typeof o[k] !== "function");
  // champ qui repère chaque élément de façon unique dans les deux listes (ou null)
  function champCle(a, b) {
    const tous = a.concat(b);
    if (tous.every(x => typeof x === "number" || typeof x === "string")) {
      const u = l => new Set(l.map(String)).size === l.length;
      return u(a) && u(b) ? "" : null;
    }
    for (const f of ["id", "i", "num"]) {
      if (!tous.every(x => estObj(x) && (typeof x[f] === "number" || typeof x[f] === "string"))) continue;
      const u = l => new Set(l.map(x => String(x[f]))).size === l.length;
      if (u(a) && u(b)) return f;
    }
    return null;
  }
  // ordre d'une liste de clés : fenêtre (on retire w au début, on ajoute t à la fin), début et fin communs (p, q, milieu m),
  // ou tout (f) — le plus court
  function codeOrdre(oa, ob) {
    if (oa.length === ob.length && oa.every((x, i) => x === ob[i])) return undefined;
    const choix = [{ f: ob }];
    const w = ob.length ? oa.indexOf(ob[0]) : -1;
    if (w >= 0 && oa.length - w <= ob.length && oa.slice(w).every((x, i) => x === ob[i])) choix.push({ w, t: ob.slice(oa.length - w) });
    let p = 0; while (p < oa.length && p < ob.length && oa[p] === ob[p]) p++;
    let q = 0; while (q < oa.length - p && q < ob.length - p && oa[oa.length - 1 - q] === ob[ob.length - 1 - q]) q++;
    choix.push({ p, q, m: ob.slice(p, ob.length - q) });
    return choix.reduce((m, c) => JSON.stringify(c).length < JSON.stringify(m).length ? c : m);
  }
  function lireOrdre(oa, c) {
    if (c.f) return c.f.slice();
    if (c.w !== undefined) return oa.slice(c.w).concat(c.t || []);
    return oa.slice(0, c.p).concat(c.m || [], oa.slice(oa.length - c.q));
  }
  function diffVal(a, b, prof) {
    if (stable(a) === stable(b)) return undefined;
    if (prof < DIFF_PROF && estObj(a) && estObj(b)) {
      const o = {}, x = [];
      clesDe(b).forEach(k => { if (a[k] === undefined) o[k] = { "=": b[k] }; else { const d = diffVal(a[k], b[k], prof + 1); if (d !== undefined) o[k] = d; } });
      clesDe(a).forEach(k => { if (b[k] === undefined) x.push(k); });
      const p = {}; if (Object.keys(o).length) p.o = o; if (x.length) p.x = x;
      return p;
    }
    if (prof < DIFF_PROF && Array.isArray(a) && Array.isArray(b)) {
      const f = champCle(a, b);
      if (f !== null) {
        const cle = f === "" ? (y => y) : (y => y[f]);
        const ka = a.map(cle), kb = b.map(cle), p = { k: f };
        const n = codeOrdre(ka, kb); if (n !== undefined) p.n = n;
        if (f !== "") {
          const avant = new Map(a.map(y => [String(cle(y)), y])), o = {};
          b.forEach(y => { const k = String(cle(y)), v = avant.get(k); if (v === undefined) o[k] = { "=": y }; else { const d = diffVal(v, y, prof + 1); if (d !== undefined) o[k] = d; } });
          if (Object.keys(o).length) p.o = o;
        }
        return p;
      }
    }
    return { "=": b };
  }
  function appliquer(a, p) {
    if (p === undefined) return a;
    if ("=" in p) return clone(p["="]);
    if ("k" in p) {
      const l = Array.isArray(a) ? a : [], f = p.k, cle = f === "" ? (y => y) : (y => y && y[f]);
      const ordre = p.n ? lireOrdre(l.map(cle), p.n) : l.map(cle);
      if (f === "") return ordre;
      const avant = new Map(l.map(y => [String(cle(y)), y]));
      return ordre.map(k => { const ks = String(k), d = p.o ? p.o[ks] : undefined; return d === undefined ? avant.get(ks) : appliquer(avant.get(ks), d); });
    }
    const o = Object.assign({}, estObj(a) ? a : {});
    (p.x || []).forEach(k => { delete o[k]; });
    Object.keys(p.o || {}).forEach(k => { o[k] = appliquer(o[k], p.o[k]); });
    return o;
  }
  // empreinte (128 bits, calcul identique partout) d'un texte : contrôle que le résultat est EXACTEMENT la version écrite
  function empreinte(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
      k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067); h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213); h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= (h2 ^ h3 ^ h4); h2 ^= h1; h3 ^= h1; h4 ^= h1;
    return [h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, "0")).join("") + ":" + str.length;
  }

  // ---------------- Numéros uniques entre appareils ----------------
  // Chaque modification reçoit un bloc de 1024 numéros (lots, alertes, mouvements…) propre à cette page :
  // si elle doit être refaite (un autre appareil a écrit entre-temps), elle redonne exactement les mêmes numéros.
  // Le compteur est partagé par les onglets du navigateur, le « tag » est tiré au hasard pour chaque page.
  const T0 = Date.UTC(2026, 0, 1) / 1000;
  const secs = () => Math.floor(Date.now() / 1000 - T0);
  const tag = Math.floor(Math.random() * 4096);
  let counter = 0;
  function newBlock() {
    counter = Math.max(counter + 1, secs(), (Number(lsGet(LKEY + "-cnt")) || 0) + 1);
    lsSet(LKEY + "-cnt", counter);
    return (counter * 4096 + tag) * 1024;
  }

  // ---------------- Découpage en deux parties (comme la version test) ----------------
  // Le présent (quelques dizaines de Ko) est réécrit à chaque modification ; les jours passés
  // (historique) sont dans une 2e partie, réécrite seulement quand elle change.
  // v5.38 : 62 jours de journal (avant : au plus 20 000 mouvements, soit 2 semaines avec 32 machines) ; JOURNAL_MAX n'est
  // plus qu'un garde-fou (la mémoire de l'appareil)
  const JOURNAL_DAYS = 62, JOURNAL_MAX = 200000, J_RECENT_MAX = 300, J_RECENT_KEEP = 100;
  // archBase (v5.36.3) : les archives connues (lues ou écrites) — un Remplir qui y est déjà y reste (voir splitIts)
  // partsBase (v5.38) : les parties rangées telles que la base les a (alertes : une alerte qui y est déjà y reste)
  function split(s, archBase, partsBase) {
    const cut = M.dayKey(s.now - 2 * DAY), recent = {}, hist = {};
    Object.keys(s.daily).forEach(k => { (k < cut ? hist : recent)[k] = s.daily[k]; });
    const keys = Object.keys(hist).sort();
    const jMin = s.now - JOURNAL_DAYS * DAY;
    let j = s.journal || [];
    if (j.length > JOURNAL_MAX || j.some(e => e.t < jMin)) { j = j.filter(e => e.t >= jMin).slice(-JOURNAL_MAX); s.journal = j; }
    let jcut = s.jcut || 0;
    const fresh = j.filter(e => (e.i || 0) > jcut);
    if (fresh.length > J_RECENT_MAX) {
      const ids = fresh.map(e => e.i || 0).sort((x, y) => x - y);
      jcut = s.jcut = ids[ids.length - J_RECENT_KEEP - 1];
    }
    const jOld = [], jRecent = [];
    j.forEach(e => { if ((e.i || 0) <= jcut) jOld.push(e); else jRecent.push(e); });
    // v5.38 : les mouvements anciens ne sont plus dans « hist » (jold vide) mais rangés par jour (parties « jAAAA-MM-JJ »)
    const sig = keys.length + "|" + (keys[0] || "") + "|" + (keys[keys.length - 1] || "") + "|" + (s.histRev || 0) + "|j0|0";
    const its = splitIts(s, archBase);
    const pr = splitParts(s, jOld, partsBase);
    const main = Object.assign({}, s, { daily: recent, journal: jRecent, events: pr.keepEv, h: sig, ha: its.arch.sig, hp: pr.hp });
    delete main.now;
    // « en ligne » est recalculé à l'affichage ; les copies de stock d'une intervention terminée ne servent plus
    main.machines = s.machines.map(m => { const c = Object.assign({}, m); delete c.online; return c; });
    main.interventions = its.keep;
    return { main, hist: { sig, days: hist, jold: [] }, arch: its.arch, parts: pr.parts };
  }
  // Remet les parties ensemble (v5.36.3 : avec les Remplir des archives, à leur place, le plus récent d'abord)
  // v5.38 : + les parties rangées (alertes, journal par jour) ; ce qui est dans « main » gagne toujours
  function assemble(main, hist, arch, parts) {
    const o = clone(main);
    if (hist && hist.days) o.daily = Object.assign({}, hist.days, o.daily);
    // journal : les jours rangés, puis « jold » (rangé là par un appareil d'avant la v5.38), puis les mouvements récents
    const ids = new Set((Array.isArray(o.journal) ? o.journal : []).map(e => e && e.i)), anciens = [];
    const ajout = e => { if (e && typeof e === "object" && !ids.has(e.i)) { ids.add(e.i); anciens.push(e); } };
    if (parts) Object.keys(parts).filter(estJour).sort().forEach(id => elems(id, parts[id]).forEach(ajout));
    if (hist && Array.isArray(hist.jold)) hist.jold.forEach(ajout);
    if (anciens.length) o.journal = clone(anciens).sort((x, y) => (x.i || 0) - (y.i || 0)).concat(Array.isArray(o.journal) ? o.journal : []);
    if (parts && parts[EV_ARCH]) o.events = mergeEvs(Array.isArray(o.events) ? o.events : [], elems(EV_ARCH, parts[EV_ARCH]));
    if (arch && Array.isArray(arch.its) && arch.its.length) o.interventions = mergeIts(Array.isArray(o.interventions) ? o.interventions : [], arch.its);
    delete o.h; delete o.ha; delete o.hp;
    fixup(o);
    o.now = Date.now();
    return o;
  }

  // ---------------- v5.36.3 : archives des Remplir (ligne « arch ») ----------------
  // Un Remplir part aux archives quand il est terminé (ou annulé) depuis plus de IT_KEEP_DAYS jours, sauf le dernier
  // non annulé de chaque machine : le serveur (ba_stock_machine : « ouverte » et « tmod ») lit seulement « main ».
  const IT_KEEP_DAYS = 7, IT_MAX = 300;               // IT_MAX : même plafond que BA.Actions.startIntervention
  const num0 = v => (v === undefined || v === null || v === "" || !isFinite(Number(v))) ? null : Number(v);
  // même calcul que le serveur : coalesce(end, invAt, start)
  const itTime = it => { const v = num0(it.end); if (v != null) return v; const w = num0(it.invAt); return w != null ? w : (num0(it.start) || 0); };
  function hash32(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  // Les archives ne font que grandir : un Remplir qui y est déjà (archBase) y reste, même si cet appareil le trouve encore
  // récent (horloges un peu différentes) ou s'il a été rouvert. Sinon un appareil pourrait l'enlever des archives pendant
  // qu'un autre l'enlève du présent : il ne serait plus nulle part. Seul le plafond (IT_MAX) en fait sortir les plus vieux.
  // Un Remplir peut donc être dans les deux : à la lecture, celui du présent gagne.
  function splitIts(s, archBase) {
    const all = Array.isArray(s.interventions) ? s.interventions : [];
    const cut = (Number(s.now) || Date.now()) - IT_KEEP_DAYS * DAY;
    const deja = new Set(archBase && Array.isArray(archBase.its) ? archBase.its.map(x => x && x.id) : []);
    const dernier = {};
    all.forEach(it => { if (it && typeof it === "object" && it.status !== "cancelled") { const k = String(it.num); if (!dernier[k] || itTime(it) > itTime(dernier[k])) dernier[k] = it; } });
    const keep = [], old = [];
    all.forEach(it => {
      if (!it || typeof it !== "object") { keep.push(it); return; }           // (jamais vu : gardé tel quel)
      const c = (it.status === "open" || !it.snaps) ? it : Object.assign({}, it, { snaps: undefined });
      const vieux = it.status !== "open" && itTime(it) < cut && dernier[String(it.num)] !== it;
      if (!vieux) keep.push(c);
      if (vieux || deja.has(it.id)) old.push(c);
    });
    // signature : change si un Remplir arrive aux archives ou en repart, change de numéro de machine, d'état, de contenu
    const part = it => [it.id, it.num, it.status, itTime(it), it.start, it.step, it.remTotal, (it.inv || []).length, (it.load || []).length, (it.rem || []).length].join(":");
    const sig = "a" + old.length + "|" + hash32(old.map(part).join(";"));
    return { keep, arch: { sig, its: old } };
  }
  const ARCH_VIDE = "a0|" + hash32("");               // signature des archives quand il n'y a rien à ranger
  // main (le présent) + archives → une seule liste, comme avant le rangement : le plus récent d'abord (début du Remplir),
  // chaque partie garde son ordre ; un Remplir présent des deux côtés : celui de « main » ; au plus IT_MAX
  function mergeIts(a, b) {
    const ids = new Set(a.map(x => x && x.id));
    const bb = clone(b.filter(x => x && typeof x === "object" && !ids.has(x.id)));
    if (!bb.length) return a.length > IT_MAX ? a.slice(0, IT_MAX) : a;
    const t = x => num0(x.start) || 0, out = [];
    let i = 0, j = 0;
    while (i < a.length || j < bb.length) {
      if (j >= bb.length || (i < a.length && t(a[i]) >= t(bb[j]))) out.push(a[i++]); else out.push(bb[j++]);
    }
    return out.length > IT_MAX ? out.slice(0, IT_MAX) : out;
  }
  // Archives : a = lues dans la base (prioritaires), b = copie de cet appareil. Si elles ne correspondent pas au présent
  // (deux appareils ont écrit au même moment, ou un appareil sur une ancienne version), on réunit les deux : rien ne se perd.
  function pickArch(a, sig, b) {
    const ok = x => x && Array.isArray(x.its);
    if (ok(a) && a.sig === sig) return a;
    if (!ok(a)) return ok(b) ? b : null;
    if (!ok(b)) return a;
    return { sig: a.sig, its: mergeIts(a.its, b.its) };
  }
  // Jours passés : a = lu dans la base (prioritaire), b = copie de cet appareil.
  // Si la copie de la base ne correspond pas au présent (deux appareils ont écrit au même moment),
  // on réunit les deux : aucun jour ni mouvement ne se perd.
  function pickHist(a, sig, b) {
    if (a && a.sig === sig) return a;
    if (!a) return b || null;
    if (!b) return a;
    const ids = new Set((a.jold || []).map(e => e.i));
    return {
      sig: a.sig, days: Object.assign({}, b.days || {}, a.days || {}),
      jold: (b.jold || []).filter(e => !ids.has(e.i)).concat(a.jold || []).sort((x, y) => (x.i || 0) - (y.i || 0))
    };
  }
  // ---------------- v5.38 : parties rangées hors de « main » (alertes « evts », journal « jAAAA-MM-JJ ») ----------------
  const EV_KEEP_DAYS = 2, EV_ARCH = "evts";
  const estJour = id => /^j\d{4}-\d{2}-\d{2}$/.test(String(id));
  const estPartie = id => id === EV_ARCH || estJour(id);
  const elems = (id, d) => { const l = d && (id === EV_ARCH ? d.evs : d.e); return Array.isArray(l) ? l : []; };
  const cleDe = id => id === EV_ARCH ? (x => x && x.id) : (x => x && x.i);
  // ordre fixe (la signature ne dépend pas de l'ordre de la mémoire) : alertes de la plus récente à la plus ancienne,
  // mouvements du plus ancien au plus récent
  const trier = (id, l) => id === EV_ARCH ? l.slice().sort((a, b) => (Number(b && b.id) || 0) - (Number(a && a.id) || 0))
                                          : l.slice().sort((a, b) => (Number(a && a.i) || 0) - (Number(b && b.i) || 0));
  // signature : alertes = contenu complet (elles changent sur place : réglée, archivée, corbeille) ; journal = nombre +
  // numéros + heures + histRev (un mouvement ancien ne change sur place qu'avec histRev, comme avant dans « hist »)
  function sigPartie(id, l, histRev) {
    if (id === EV_ARCH) return "e" + l.length + "|" + hash32(l.map(stable).join(";"));
    let ck = 0; l.forEach(e => { ck = (ck + (Number(e && e.t) || 0) + (Number(e && e.i) || 0)) % 1e9; });
    return "j" + l.length + "|" + ck + "|" + (histRev || 0);
  }
  function faire(id, l, histRev) {
    const t = trier(id, l);
    return id === EV_ARCH ? { sig: sigPartie(id, t, histRev), evs: t } : { sig: sigPartie(id, t, histRev), d: id.slice(1), e: t };
  }
  // quand une alerte a-t-elle fini (réglée, mise à la corbeille… ; à défaut : son heure)
  const evFin = e => Math.max(num0(e.resolvedAt) || 0, typeof e.deleted === "number" ? e.deleted : 0, num0(e.t) || 0);
  const evVieille = (e, cut) => !!(e.resolved || e.archived || e.deleted) && evFin(e) < cut;
  // Parties d'une version des données. Alertes : rangée = finie depuis plus de EV_KEEP_DAYS jours ; une alerte déjà rangée
  // (partsBase) y reste tant qu'elle existe (sinon un appareil à l'horloge en retard pourrait la retirer des archives pendant
  // qu'un autre la retire du présent) ; une alerte rangée puis rouverte est aussi dans le présent, qui gagne à la lecture.
  // Journal : les mouvements anciens (au-delà de jcut), par jour ; un jour connu de la base qui n'a plus de mouvement est
  // réécrit vide (une suppression n'est jamais oubliée), sauf s'il a passé les 62 jours.
  function splitParts(s, jOld, partsBase) {
    const parts = {}, hp = {}, rev = s.histRev || 0;
    const cut = (Number(s.now) || Date.now()) - EV_KEEP_DAYS * DAY;
    const pb = partsBase || {};
    const deja = new Set(elems(EV_ARCH, pb[EV_ARCH]).map(e => e && e.id));
    const keepEv = [], oldEv = [];
    (Array.isArray(s.events) ? s.events : []).forEach(e => {
      if (!e || typeof e !== "object") { keepEv.push(e); return; }
      const vieille = evVieille(e, cut);
      if (!vieille) keepEv.push(e);
      if (vieille || deja.has(e.id)) oldEv.push(e);
    });
    if (oldEv.length || pb[EV_ARCH]) parts[EV_ARCH] = faire(EV_ARCH, oldEv, rev);
    const jours = {};
    jOld.forEach(e => { const k = "j" + M.dayKey(e.t); if (estJour(k)) (jours[k] = jours[k] || []).push(e); });
    const jMin = "j" + M.dayKey((Number(s.now) || Date.now()) - JOURNAL_DAYS * DAY);
    Object.keys(pb).filter(id => estJour(id) && id >= jMin && !jours[id]).forEach(id => { jours[id] = []; });
    Object.keys(jours).forEach(id => { parts[id] = faire(id, jours[id], rev); });
    Object.keys(parts).forEach(id => { hp[id] = parts[id].sig; });
    return { parts, hp, keepEv };
  }
  // Alertes de « main » + alertes rangées (celles de « main » gagnent) : la plus récente d'abord, chaque liste garde son ordre
  function mergeEvs(a, b) {
    const ids = new Set(a.map(x => x && x.id));
    const bb = clone(b.filter(x => x && typeof x === "object" && !ids.has(x.id)));
    if (!bb.length) return a;
    const k = x => Number(x && x.id) || 0, out = [];
    let i = 0, j = 0;
    while (i < a.length || j < bb.length) {
      if (j >= bb.length || (i < a.length && k(a[i]) >= k(bb[j]))) out.push(a[i++]); else out.push(bb[j++]);
    }
    return out;
  }
  // Lecture : r = la partie dans la base, sig = ce que « main » attend, b = ce que cet appareil avait. Si la base ne correspond
  // pas à « main » (deux appareils ont écrit au même moment), on réunit les deux : rien ne se perd.
  function pickPart(id, r, sig, b, histRev) {
    const ok = x => x && typeof x === "object" && Array.isArray(id === EV_ARCH ? x.evs : x.e);
    if (ok(r) && r.sig === sig) return r;
    if (!ok(r)) return ok(b) ? b : null;
    if (!ok(b)) return r;
    const cle = cleDe(id), dans = new Set(elems(id, r).map(cle));
    const u = faire(id, elems(id, r).concat(elems(id, b).filter(x => !dans.has(cle(x)))), histRev);
    u.sig = r.sig;                                       // ce que la base a : la version réunie sera réécrite
    return u;
  }
  // Écriture refusée (un autre appareil a écrit la même partie entre-temps) : réunion élément par élément entre
  // base = ce que cet appareil avait lu, loc = sa version, r = la version actuelle de la base. Un élément changé ou ajouté ici
  // garde notre version ; changé ou ajouté là-bas, la leur ; supprimé d'un côté sans être changé de l'autre : supprimé.
  function merge3(id, base, loc, r, histRev) {
    const cle = cleDe(id), S = x => stable(x);
    const mB = new Map(elems(id, base).map(x => [cle(x), x])), mL = new Map(elems(id, loc).map(x => [cle(x), x])), mR = new Map(elems(id, r).map(x => [cle(x), x]));
    const out = [];
    new Set([...mB.keys(), ...mL.keys(), ...mR.keys()]).forEach(k => {
      const b = mB.get(k), l = mL.get(k), rr = mR.get(k);
      const lChange = l !== undefined && (b === undefined || S(l) !== S(b)), rChange = rr !== undefined && (b === undefined || S(rr) !== S(b));
      if (l !== undefined && rr !== undefined) out.push(lChange ? l : rr);
      else if (l !== undefined) { if (b === undefined || lChange) out.push(l); }        // absent là-bas : nouveau ici, ou supprimé là-bas
      else if (rr !== undefined) { if (b === undefined || rChange) out.push(rr); }      // absent ici : nouveau là-bas, ou supprimé ici
    });
    return faire(id, clone(out), histRev);
  }

  // Champs indispensables (données anciennes ou incomplètes)
  function fixup(o) {
    ["machines", "events", "journal", "interventions", "missions", "orders", "customTypes", "calendar", "moves"].forEach(k => { if (!Array.isArray(o[k])) o[k] = []; });
    ["daily", "dayDecisions", "profileManual"].forEach(k => { if (!o[k] || typeof o[k] !== "object") o[k] = {}; });
    o.settings = Object.assign(clone(C.defaults), o.settings || {});
    o.settings.forecast = Object.assign({}, C.defaults.forecast, o.settings.forecast || {});
    o.machines.forEach(m => { if (!Array.isArray(m.sels)) m.sels = []; m.sels.forEach(sel => { if (!Array.isArray(sel.lots)) sel.lots = []; M.sortLots(sel); }); });
    if (!(o.seq >= 1)) o.seq = 1;
  }

  // ---------------- Données de départ ----------------
  function emptyState() {
    const now = Date.now();
    const s = {
      v: 1, hv: 2, seq: 1, now, epoch: Math.random().toString(36).slice(2, 10), thr48: true,
      real: { v: 5, created: now },
      settings: clone(C.defaults),
      machines: [], events: [], journal: [], daily: {}, interventions: [], missions: [], orders: [], customTypes: [],
      calendar: [], dayDecisions: {}, profileManual: {}, moves: []      // moves : pain à déplacer d'une sélection à l'autre (v5.6)
    };
    s.calendar = BA.Forecast.seedCalendar(now);
    s.calendar.forEach(e => { e.id = s.seq++; });
    return s;
  }

  // Une machine réelle (mêmes champs que dans la version test, sans simulateur)
  function newMachine(o) {
    return {
      num: Number(o.num), id: o.id || null, street: o.street || "", city: o.city || "", region: o.region === "bxl" ? "bxl" : "vl",
      serial: o.serial || "", link: false, door: false, power: false, powerUntil: null,
      temp: o.temp != null && isFinite(o.temp) ? Number(o.temp) : null, tempUntil: null,
      lastSale: null, lastSeen: o.lastSeen || null, nextSale: null, sels: []
    };
  }

  // Type de pain d'après le nom d'un produit de la v3
  function typeFromName(s, name) {
    const n = String(name || "").toLowerCase();
    if (/blanc|wit\b|witbrood|white/.test(n)) return "blanc";
    if (/gris|grijs|grey|gray/.test(n)) return "gris";
    if (/complet|volkoren|wholemeal|whole/.test(n)) return "complet";
    if (/maya/.test(n)) return "maya";
    if (/sandwich|pistolet/.test(n)) return "sandwich";
    return M.ensureType(s, String(name || "").trim() || "Pain") || "blanc";
  }
  // Bruxelles (calendrier scolaire de la Fédération Wallonie-Bruxelles) ou Flandre
  const BXL = /brux|brussel|ixelles|elsene|molenbeek|schaerbeek|schaarbeek|anderlecht|jette|etterbeek|uccle|ukkel|forest|vorst|evere|ganshoren|koekelberg|laeken|laken|saint-gilles|sint-gillis|saint-josse|woluwe|watermael|auderghem|oudergem|berchem-sainte|haren|neder-over/i;
  const regionOf = city => BXL.test(String(city || "")) ? "bxl" : "vl";

  // Événements de départ (machine vide, pain qui manque…)
  function startEvents(s) {
    s.machines.forEach(m => M.stockAlerts(s, m, m.sels.map(x => x.type)));     // v5.34.5 : par type de pain (plus « sélection vide »)
  }

  // ---------------- Reprise des données de la v3 (Supabase) ----------------
  async function fromV3() {
    const s = emptyState();
    const sb = BA.DB.raw();
    const rows = await BA.DB.getAllMachines();
    const since = new Date(Date.now() - 400 * DAY).toISOString();
    let num = 0;
    for (const row of rows) {
      num++;
      const m = newMachine({
        num, id: row.id, street: row.name || row.id, city: row.city || "", region: regionOf(row.city),
        serial: row.serial || String(row.id || "").replace(/^FAS-/i, ""), temp: row.temp_c,
        lastSeen: row.last_seen ? Date.parse(row.last_seen) || null : null
      });
      const products = (await BA.DB.getProducts(row.id)).slice().sort((a, b) => Number(a.selection) - Number(b.selection));
      products.forEach(p => {
        const n = Number(p.selection);
        if (!Number.isInteger(n) || n < 1 || n > 999 || M.sel(m, n)) return;
        const cap = Math.max(1, Math.min(50, Math.round(Number(p.capacity) || 6)));
        const qty = Math.max(0, Math.min(cap, Math.round(Number(p.qty) || 0)));
        const price = Number(p.price);
        const sel = { n, type: typeFromName(s, p.name), cap, price: isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : s.settings.salePrice, lots: [] };
        // date de livraison inconnue : « (estimé) », à corriger dans Détails machine
        if (qty > 0) sel.lots.push({ id: s.seq++, qty, date: M.lastDelivery(s.now, M.deliveryHour(s)), kept: false, estimated: true });
        m.sels.push(sel);
      });
      s.machines.push(m);
      // ventes enregistrées par la v3 → résumé par jour (statistiques, prévisions)
      const typeOf = {}; m.sels.forEach(x => { typeOf[x.n] = x.type; });
      for (let a = 0; a < 200000; a += 1000) {
        const res = await sb.from("sales").select("created_at, selection, price").eq("machine_id", row.id)
          .gte("created_at", since).order("id", { ascending: true }).range(a, a + 999);
        if (res.error) throw new Error(res.error.message);
        const list = res.data || [];
        list.forEach(v => {
          const t = Date.parse(v.created_at); if (!t) return;
          const k = M.dayKey(t), day = s.daily[k] || (s.daily[k] = {});
          const r = day[num] || (day[num] = { s: 0, r: 0, l: 0, x: 0, c: 0 });
          r.s += 1; r.r = Math.round((r.r + (Number(v.price) || 0)) * 100) / 100;
          const ty = typeOf[Number(v.selection)];
          if (ty) { r.y = r.y || {}; r.y[ty] = (r.y[ty] || 0) + 1; }
        });
        if (list.length < 1000) break;
      }
    }
    startEvents(s);
    s.real.importedV3 = { at: s.now, machines: rows.length };
    return s;
  }

  // ================= Où sont gardées les données =================
  // Supabase : table ba_state (id, version, data, updated_at, updated_by)
  const SetupError = function (msg) { this.message = msg; this.setup = true; };
  const tableMissing = err => /ba_state/i.test(err && err.message || "") && /(does not exist|could not find|schema cache|relation)/i.test(err.message || "");
  const Cloud = {
    sb() { return BA.DB.raw(); },
    check(res) {
      if (res.error) {
        if (tableMissing(res.error)) throw new SetupError(res.error.message);
        throw new Error(res.error.message || String(res.error));
      }
      return res.data;
    },
    async load() {
      const rows = this.check(await this.sb().from("ba_state").select("id, version, data").in("id", ["main", "hist", "arch"])) || [];
      return { main: rows.find(r => r.id === "main") || null, hist: rows.find(r => r.id === "hist") || null, arch: rows.find(r => r.id === "arch") || null };
    },
    async fetchMain() { return this.check(await this.sb().from("ba_state").select("id, version, data").eq("id", "main").maybeSingle()); },
    async fetchHist() { const r = this.check(await this.sb().from("ba_state").select("id, version, data").eq("id", "hist").maybeSingle()); return r ? r.data : null; },
    // v5.36.3 : archives des Remplir — { version, data } ou null (pas encore de ligne « arch »)
    async fetchArch() { const r = this.check(await this.sb().from("ba_state").select("id, version, data").eq("id", "arch").maybeSingle()); return r ? { version: Number(r.version), data: r.data } : null; },
    // Écriture seulement si personne ne l'a changée depuis « version » (0 = pas encore de ligne : création)
    async saveArch(version, arch) {
      const now = new Date().toISOString();
      if (!version) {
        const res = await this.sb().from("ba_state").insert({ id: "arch", version: 1, data: arch, updated_at: now, updated_by: String(tag) });
        if (res.error) {
          if (res.error.code === "23505" || /duplicate|unique/i.test(res.error.message || "")) return { ok: false };
          this.check(res);
        }
        return { ok: true, version: 1 };
      }
      const rows = this.check(await this.sb().from("ba_state")
        .update({ data: arch, version: version + 1, updated_at: now, updated_by: String(tag) })
        .eq("id", "arch").eq("version", version).select("version")) || [];
      return rows.length === 1 ? { ok: true, version: Number(rows[0].version) } : { ok: false };
    },
    async version() { const r = this.check(await this.sb().from("ba_state").select("version").eq("id", "main").maybeSingle()); return r ? Number(r.version) : 0; },
    // v5.38 : changements de « main » depuis la version « depuis » (au plus n, dans l'ordre) ; table absente : null
    async fetchDiffs(depuis, n) {
      const res = await this.sb().from("ba_main_diffs").select("v, de, d, h").gt("v", depuis).order("v", { ascending: true }).limit(n);
      if (res.error) {
        if (/ba_main_diffs/i.test(res.error.message || "") && /(does not exist|could not find|schema cache|relation)/i.test(res.error.message || "")) return null;
        throw new Error(res.error.message);
      }
      return res.data || [];
    },
    async saveDiff(row) {
      const res = await this.sb().from("ba_main_diffs").insert(row);
      if (res.error) { const e = new Error(res.error.message); e.absente = /ba_main_diffs/i.test(res.error.message || "") && /(does not exist|could not find|schema cache|relation)/i.test(res.error.message || ""); throw e; }
    },
    // v5.38 : au démarrage, quand « main » vient de la copie de cet appareil + ses changements : le reste seulement
    async loadSansMain() {
      const rows = this.check(await this.sb().from("ba_state").select("id, version, data").in("id", ["hist", "arch"])) || [];
      return { hist: rows.find(r => r.id === "hist") || null, arch: rows.find(r => r.id === "arch") || null };
    },
    // v5.38 : noms des lignes de journal rangé (« jAAAA-MM-JJ ») dans la base
    async listParts() {
      const rows = this.check(await this.sb().from("ba_state").select("id").gte("id", "j").lt("id", "k")) || [];
      return rows.map(r => r.id);
    },
    // v5.38 : parties rangées (alertes « evts », journal « jAAAA-MM-JJ ») — [{ id, version, data }] ; par paquets de 40
    async fetchParts(ids) {
      let out = [];
      for (let a = 0; a < ids.length; a += 40) {
        const rows = this.check(await this.sb().from("ba_state").select("id, version, data").in("id", ids.slice(a, a + 40))) || [];
        out = out.concat(rows.map(r => ({ id: r.id, version: Number(r.version) || 0, data: r.data })));
      }
      return out;
    },
    // Écriture seulement si personne ne l'a changée depuis « version » (0 = pas encore de ligne : création)
    async savePart(id, version, data) {
      const now = new Date().toISOString();
      if (!version) {
        const res = await this.sb().from("ba_state").insert({ id, version: 1, data, updated_at: now, updated_by: String(tag) });
        if (res.error) {
          if (res.error.code === "23505" || /duplicate|unique/i.test(res.error.message || "")) return { ok: false };
          this.check(res);
        }
        return { ok: true, version: 1 };
      }
      const rows = this.check(await this.sb().from("ba_state")
        .update({ data, version: version + 1, updated_at: now, updated_by: String(tag) })
        .eq("id", id).eq("version", version).select("version")) || [];
      return rows.length === 1 ? { ok: true, version: Number(rows[0].version) } : { ok: false };
    },
    // Création (premier démarrage) : faux si un autre appareil l'a créée juste avant
    async create(main, hist) {
      const now = new Date().toISOString();
      const res = await this.sb().from("ba_state").insert([
        { id: "hist", version: 1, data: hist, updated_at: now, updated_by: String(tag) },
        { id: "main", version: 1, data: main, updated_at: now, updated_by: String(tag) }
      ]);
      if (res.error) {
        if (res.error.code === "23505" || /duplicate|unique/i.test(res.error.message || "")) return false;
        this.check(res);
      }
      return true;
    },
    async saveHist(hist) {
      this.check(await this.sb().from("ba_state").upsert({ id: "hist", version: 1, data: hist, updated_at: new Date().toISOString(), updated_by: String(tag) }));
    },
    // Écriture seulement si personne n'a écrit depuis la version « version »
    async saveMain(version, main) {
      const rows = this.check(await this.sb().from("ba_state")
        .update({ data: main, version: version + 1, updated_at: new Date().toISOString(), updated_by: String(tag) })
        .eq("id", "main").eq("version", version).select("version")) || [];
      return rows.length === 1 ? { ok: true, version: Number(rows[0].version) } : { ok: false };
    },
    subscribe(onChange) {
      try {
        this.sb().channel("broodautomate-v5")
          .on("postgres_changes", { event: "*", schema: "public", table: "ba_state" }, p => {
            // (une ligne très grande peut arriver sans ses colonnes : on vérifie alors la version)
            const row = (p && p.new) || {};
            if (row.id && row.id !== "main") return;
            if (row.id && String(row.updated_by) === String(tag) && Number(row.version) <= base.version) return;     // notre propre écriture
            onChange();
          })
          .subscribe();
      } catch (e) { console.warn("Temps réel indisponible :", e.message); }
    }
  };
  // Mode local : la même chose dans le navigateur
  const Local = {
    read() { return lsGet(LOCAL_DB); },
    async load() { const d = this.read(); return d && d.main ? { main: { version: d.version, data: d.main }, hist: { data: d.hist }, arch: d.arch ? { version: d.archVer || 1, data: d.arch } : null } : { main: null, hist: null, arch: null }; },
    async fetchMain() { const d = this.read(); return d && d.main ? { id: "main", version: d.version, data: d.main } : null; },
    async fetchHist() { const d = this.read(); return d ? d.hist : null; },
    async fetchArch() { const d = this.read(); return d && d.arch ? { version: d.archVer || 1, data: d.arch } : null; },
    async saveArch(version, arch) {
      const d = this.read() || { version: 0 };
      if ((d.arch ? d.archVer || 1 : 0) !== (version || 0)) return { ok: false };
      d.arch = arch; d.archVer = (version || 0) + 1;
      if (!lsSet(LOCAL_DB, d)) throw new Error("plus de place dans le navigateur");
      return { ok: true, version: d.archVer };
    },
    async version() { const d = this.read(); return d ? d.version : 0; },
    async fetchParts(ids) { const d = this.read(), p = (d && d.parts) || {}; return ids.filter(id => p[id]).map(id => ({ id, version: p[id].version, data: p[id].data })); },
    async savePart(id, version, data) {
      const d = this.read() || { version: 0 }; d.parts = d.parts || {};
      if ((d.parts[id] ? d.parts[id].version : 0) !== (version || 0)) return { ok: false };
      d.parts[id] = { version: (version || 0) + 1, data };
      if (!lsSet(LOCAL_DB, d)) throw new Error("plus de place dans le navigateur");
      return { ok: true, version: d.parts[id].version };
    },
    async create(main, hist) { const d = this.read(); if (d && d.main) return false; return lsSet(LOCAL_DB, Object.assign(d || {}, { version: 1, main, hist })); },
    async saveHist(hist) { const d = this.read() || { version: 0 }; d.hist = hist; if (!lsSet(LOCAL_DB, d)) throw new Error("plus de place dans le navigateur"); },
    async saveMain(version, main) {
      const d = this.read();
      if (!d || d.version !== version) return { ok: false };
      d.version = version + 1; d.main = main;
      if (!lsSet(LOCAL_DB, d)) throw new Error("plus de place dans le navigateur");
      return { ok: true, version: d.version };
    },
    subscribe(onChange) { window.addEventListener("storage", e => { if (e.key === LOCAL_DB) onChange(); }); }
  };

  // ================= État et synchronisation =================
  let state = null;
  let backend = null;
  let base = { version: 0, stable: "", histSig: null, archSig: null, archVer: 0 };   // dernière version connue de la base
  let histCache = null;                                    // dernière partie « jours passés » lue / écrite
  let archCache = null;                                    // v5.36.3 : dernières archives des Remplir lues / écrites
  let pending = [];                                         // modifications pas encore confirmées par la base
  let pushing = false, pushAgain = false, pullAgain = false;
  let pushTimer = null, retryMs = 2000;
  const subs = [];
  const status = { mode: CLOUD ? "cloud" : "local", sync: "ok", error: "", lastSync: 0, lost: null };

  function notify() { subs.forEach(f => { try { f(state); } catch (e) { console.error(e); } }); }
  function setSync(v, err) {
    const changed = status.sync !== v || status.error !== (err || "");
    status.sync = v; status.error = err || "";
    if (v === "ok") status.lastSync = Date.now();
    if (changed && BA.Shell && BA.Shell.refreshChrome && BA.Shell.ctx) { try { BA.Shell.refreshChrome(); } catch (e) { /* rien */ } }
  }

  // Copie sur cet appareil (sert si le réseau est coupé au démarrage)
  // v5.25 : le présent va dans le stockage habituel ; l'historique (gros) dans IndexedDB, seulement quand il change ;
  // les actions pas encore envoyées sont gardées avec leur nom et leurs valeurs (refaites au prochain démarrage si besoin)
  let cachedHistSig = null;
  // v5.25 : historique de l'appareil illisible au démarrage sans réseau (IndexedDB vidé, écriture pas terminée…) : tant que
  // celui de la base n'a pas été relu, rien n'est écrit à sa place (ni dans la base, ni sur l'appareil)
  let histMissing = false;
  // v5.36.3 : même chose pour les archives des Remplir : tant que celles de la base n'ont pas été relues, elles ne sont jamais
  // réécrites (sinon un appareil qui ne les a pas pourrait les vider)
  let cachedArchSig = null, archMissing = false;
  // v5.38 : parties rangées (alertes « evts », journal par jour) — partsDb[id] = ce que la BASE a : { data, ver, sig }
  // (data null : pas de ligne). partsMissing : démarrage sans réseau : elles sont relues dans la base avant toute écriture.
  let partsDb = {}, partsMissing = false, partsHint = [];
  // v5.38 : copie EXACTE de « main » tel que la base l'a, à la version base.version (sert à écrire et lire ses changements).
  // Gardée aussi sur l'appareil (IndexedDB « base ») : au démarrage suivant, seuls les changements depuis sont téléchargés.
  let baseObj = null, diffsOff = false;
  const diffStats = { lus: 0, complets: 0, ecrits: 0, refus: 0, demarrage: "" };
  function setBaseObj(version, obj, st) {
    baseObj = obj || null;
    if (CLOUD && obj) IDB.set("base", { version, obj, h: empreinte(st || stable(obj)) });
  }
  // Écrit ce qui a changé entre la version « avant » (sa copie exacte) et la nouvelle (sans attendre ; en cas d'échec, les
  // autres appareils relisent tout « main », comme avant). Trop gros (plus de 60 % de « main ») : pas écrit.
  function ecrireDiff(avant, v, nouv, st) {
    if (diffsOff || !avant.obj || !(avant.v > 0) || !backend.saveDiff) return;
    let d;
    try { d = diffVal(avant.obj, nouv, 0) || {}; } catch (e) { console.warn("Changements de main :", e.message); return; }
    if (JSON.stringify(d).length > st.length * 0.6) return;
    backend.saveDiff({ v, de: avant.v, d, h: empreinte(st) })
      .then(() => { diffStats.ecrits++; })
      .catch(e => { if (e.absente) diffsOff = true; else console.warn("Changements de main non écrits :", e.message); });
  }
  // Dernière version de « main » : par ses changements depuis notre copie exacte si possible (chaîne complète, empreinte
  // vérifiée), sinon en entier. vConnue : version actuelle si on la connaît déjà. Rend { row, st } (st : texte stable).
  async function lireMain(vConnue) {
    if (vConnue > 0 && vConnue === base.version && baseObj) return { row: { id: "main", version: base.version, data: baseObj }, st: base.stable };   // déjà à jour
    if (!diffsOff && baseObj && base.version > 0 && backend.fetchDiffs) {
      try {
        const [v, diffs] = await Promise.all([vConnue > 0 ? Promise.resolve(vConnue) : backend.version(), backend.fetchDiffs(base.version, DIFF_MAX)]);
        if (diffs === null) diffsOff = true;
        else if (v > base.version && v - base.version <= DIFF_MAX) {
          const l = diffs.filter(d => Number(d.v) <= v);
          const chaine = l.length === v - base.version && l.every((d, i) => Number(d.v) === base.version + i + 1 && Number(d.de) === Number(d.v) - 1);
          if (chaine) {
            let o = baseObj;
            for (const d of l) o = appliquer(o, d.d);
            const st = stable(o);
            if (empreinte(st) === l[l.length - 1].h) { diffStats.lus++; return { row: { id: "main", version: v, data: o }, st }; }
            diffStats.refus++;
            console.warn("Changements de main : empreinte différente, lecture complète");
          }
        }
      } catch (e) { console.warn("Changements de main illisibles :", e.message); }
    }
    diffStats.complets++;
    const row = await backend.fetchMain();
    return { row, st: row ? stable(row.data) : "" };
  }
  // Démarrage : la copie exacte de la dernière visite + les changements depuis ; sinon tout, comme avant
  async function chargerDepart() {
    const b = CLOUD && backend.fetchDiffs ? await IDB.get("base") : null;
    if (b && b.obj && b.version > 0) {
      try {
        const st0 = stable(b.obj);
        if (empreinte(st0) === b.h) {
          const [v, diffs] = await Promise.all([backend.version(), backend.fetchDiffs(b.version, DIFF_MAX)]);
          let obj = null, st = "";
          if (diffs === null) diffsOff = true;
          else if (v === b.version) { obj = b.obj; st = st0; }
          else if (v > b.version && v - b.version <= DIFF_MAX) {
            const l = diffs.filter(d => Number(d.v) <= v);
            if (l.length === v - b.version && l.every((d, i) => Number(d.v) === b.version + i + 1 && Number(d.de) === Number(d.v) - 1)) {
              let o = b.obj; for (const d of l) o = appliquer(o, d.d);
              st = stable(o);
              if (empreinte(st) === l[l.length - 1].h) obj = o; else diffStats.refus++;
            }
          }
          if (obj) {
            const reste = await backend.loadSansMain();
            diffStats.demarrage = v === b.version ? "copie" : "changements";
            return { main: { id: "main", version: v, data: obj }, hist: reste.hist, arch: reste.arch, st };
          }
        }
      } catch (e) { if (e.setup) throw e; console.warn("Démarrage par les changements impossible :", e.message); }
    }
    diffStats.demarrage = "complet";
    return backend.load();
  }
  const cachedPartSig = {};                                // parties déjà copiées dans IndexedDB (signature)
  const partsBase = () => { const o = {}; Object.keys(partsDb).forEach(id => { if (partsDb[id] && partsDb[id].data) o[id] = partsDb[id].data; }); return o; };
  const partsToSave = sp => Object.keys(sp.parts).filter(id => !partsDb[id] || partsDb[id].sig !== sp.parts[id].sig);
  const doSplit = () => split(state, archCache, partsBase());
  function opsToKeep() {
    return pending.map(op => op.desc ? { t: op.t, first: op.first, desc: op.desc } : (op.derived || op.part) ? null : { t: op.t, first: op.first, unknown: true }).filter(Boolean);
  }
  function writeCache() {
    if (!state) return;
    const sp = doSplit();
    // v5.38 : parties rangées : leur signature ici, ce que la base en a, et leur contenu dans IndexedDB (seulement quand il change)
    const parts = {};
    Object.keys(sp.parts).forEach(id => { parts[id] = { sig: sp.parts[id].sig, db: partsDb[id] ? partsDb[id].sig : null, ver: partsDb[id] ? partsDb[id].ver || 0 : 0 }; });
    lsSet(LKEY, { url: CLOUD ? C.supabase.url : "local", version: base.version, dirty: pending.length > 0, main: sp.main, histSig: histMissing ? "?" : sp.hist.sig,
      archSig: archMissing ? "?" : sp.arch.sig, archVer: base.archVer || 0, archDbSig: base.archSig, parts, partsMissing, ops: opsToKeep(), at: Date.now() });
    if (!partsMissing) {
      Object.keys(sp.parts).forEach(id => {
        const p = sp.parts[id];
        if (cachedPartSig[id] === p.sig) return;
        cachedPartSig[id] = p.sig;
        IDB.set("p:" + id, p).then(ok => { if (ok === false && cachedPartSig[id] === p.sig) delete cachedPartSig[id]; });
      });
      Object.keys(cachedPartSig).forEach(id => { if (!sp.parts[id]) { delete cachedPartSig[id]; IDB.del("p:" + id); } });   // jours passés au-delà de 62 jours
    }
    if (!histMissing && sp.hist.sig !== cachedHistSig) {
      const sig = sp.hist.sig; cachedHistSig = sig;
      IDB.set("hist", sp.hist).then(ok => { if (ok === false && cachedHistSig === sig) cachedHistSig = null; });
    }
    if (!archMissing && sp.arch.sig !== cachedArchSig) {
      const sig = sp.arch.sig; cachedArchSig = sig;
      IDB.set("arch", sp.arch).then(ok => { if (ok === false && cachedArchSig === sig) cachedArchSig = null; });
    }
  }
  // Copie de l'appareil au démarrage : l'historique est lu dans IndexedDB (ancienne forme : dans la même clé)
  async function readCache() {
    const cache = lsGet(LKEY);
    if (cache && !cache.hist && cache.histSig) {
      const h = await IDB.get("hist");
      cache.hist = h && h.sig === cache.histSig ? h : null;
      if (cache.hist) cachedHistSig = cache.hist.sig;
      else cache.histStale = h || null;            // pas le bon : sert seulement à l'affichage hors ligne
    }
    if (cache && !cache.arch && cache.archSig) {
      const a = await IDB.get("arch");
      cache.arch = a && Array.isArray(a.its) && a.sig === cache.archSig ? a : null;
      if (cache.arch) cachedArchSig = cache.arch.sig;
      else cache.archStale = a && Array.isArray(a.its) ? a : null;   // pas le bon : sert seulement à l'affichage hors ligne
    }
    // v5.38 : parties rangées (alertes, journal par jour) copiées sur cet appareil
    if (cache && cache.parts && typeof cache.parts === "object") {
      cache.partsData = {};
      await Promise.all(Object.keys(cache.parts).filter(estPartie).map(async id => {
        const p = await IDB.get("p:" + id);
        if (p && p.sig === cache.parts[id].sig) { cache.partsData[id] = p; cachedPartSig[id] = p.sig; }
      }));
    }
    return cache;
  }
  // Avant le premier envoi : l'historique de la base remis dans les données (les jours que seul cet appareil a sont gardés)
  async function reloadHist() {
    const h = await backend.fetchHist();
    if (h) {
      const sp = doSplit();
      histCache = pickHist(h, null, sp.hist);
      state = assemble(sp.main, histCache, sp.arch, sp.parts);
      base.histSig = h.sig;
    }
    histMissing = false;
    notify();
  }
  // v5.36.3 : archives des Remplir relues dans la base et réunies avec celles de cet appareil (rien ne se perd) ;
  // aussi quand une autre page les a changées pendant qu'on voulait les écrire
  async function reloadArch() {
    const r = await backend.fetchArch();
    const sp = doSplit();
    archCache = pickArch(r ? r.data : null, null, sp.arch);
    state = assemble(sp.main, sp.hist, archCache, sp.parts);
    base.archSig = r && r.data ? r.data.sig : null;
    base.archVer = r ? r.version : 0;
    archMissing = false;
    notify();
  }
  // Faut-il écrire les archives ? (pas de ligne « arch » tant qu'il n'y a rien à y ranger)
  const archToSave = sp => sp.arch.sig !== base.archSig && (sp.arch.its.length > 0 || (base.archVer || 0) > 0);
  // v5.38 : démarrage sans réseau : les parties rangées de la base sont relues et réunies avec celles de cet appareil
  // (rien ne se perd ; pour un même élément, la version de cet appareil, qui a des modifications pas encore envoyées), avant
  // toute écriture. ids : celles de cet appareil, celles de la base qu'il connaît et celles que citait sa copie de « main ».
  async function reloadParts() {
    const sp = doSplit();
    const ids = [...new Set(Object.keys(sp.parts).concat(Object.keys(partsDb), partsHint).filter(estPartie))];
    const rows = ids.length ? await backend.fetchParts(ids) : [];
    const contenu = {};
    ids.forEach(id => {
      const r = rows.find(x => x.id === id) || null, R = r ? r.data : null;
      const c = pickPart(id, sp.parts[id] || null, null, R, state.histRev || 0);
      if (c) contenu[id] = c;
      partsDb[id] = { data: R, ver: r ? Number(r.version) || 0 : 0, sig: R ? R.sig : null };
    });
    state = assemble(sp.main, sp.hist, sp.arch, contenu);
    partsMissing = false; partsHint = [];
    notify();
  }
  // v5.38 : écriture d'une partie refusée (un autre appareil l'a écrite entre-temps) : relue, puis réunie élément par élément
  // avec la nôtre (voir merge3) ; la version réunie sera écrite au tour suivant
  async function reloadPart(id) {
    const sp = doSplit();
    const old = partsDb[id] ? partsDb[id].data : null;
    const rows = await backend.fetchParts([id]);
    const r = rows.find(x => x.id === id) || null, R = r ? r.data : null;
    const contenu = Object.assign({}, sp.parts);
    contenu[id] = merge3(id, old, sp.parts[id] || null, R, state.histRev || 0);
    partsDb[id] = { data: R, ver: r ? Number(r.version) || 0 : 0, sig: R ? R.sig : null };
    state = assemble(sp.main, sp.hist, sp.arch, contenu);
    notify();
  }

  // ---------------- v5.25 : actions refaites après un redémarrage ----------------
  // BA.Actions donne à chaque modification le nom de l'action et ses valeurs (Store.track). Pour la refaire sur une
  // version plus récente des données, on rappelle la même action : ses changements sont faits directement sur cet état.
  let track = null, replayInto = null;
  function replayFn(desc) {
    return s => {
      const prev = replayInto; replayInto = s;
      try { return BA.Actions[desc.a].apply(BA.Actions, desc.args); }
      finally { replayInto = prev; }
    };
  }

  // Une modification : faite tout de suite ici, refaite à l'identique si elle doit l'être sur une version plus récente
  // rejeu : la modification est REFAITE sur une version plus récente de la base (v5.38 : BA.Actions le sait par s.__rejeu,
  // pour garder un geste fait sur place quand l'étape a été annulée ailleurs entre-temps ; jamais enregistré)
  function runOp(s, op, rejeu) {
    const prev = s.seq || 0;
    s.now = op.t;
    s.seq = op.first;
    if (rejeu) s.__rejeu = true;
    let res;
    try { res = op.fn(s); }
    catch (e) { console.error("Modification impossible :", e); }
    finally {
      delete s.__rejeu;
      s.seq = Math.max(prev, s.seq || 0); s.now = Date.now();
      s.applied = (Array.isArray(s.applied) ? s.applied : []).concat(op.first).slice(-APPLIED_MAX);
    }
    return res;
  }
  const APPLIED_MAX = 300;

  // Modifications faites hors ligne lors d'une visite précédente (page fermée avant l'envoi)
  let orphan = null;
  function resumeDirty(cache) {
    const op = { fn: () => {}, t: Date.now(), first: newBlock(), derived: true };     // repère : « cette copie a bien été envoyée »
    runOp(state, op);
    pending.push(op);
    orphan = { cache, first: op.first };
  }
  function markLost(cache) {
    status.lost = Date.now();
    lsSet(LKEY + "-perdu", Object.assign({}, cache, { hist: undefined, histStale: undefined, lostAt: status.lost }));   // v5.25 : sans l'historique (il est dans la base) : petite copie
    console.warn("Modifications hors ligne non envoyées : copie gardée dans", LKEY + "-perdu");
    // découvert après le démarrage : message tout de suite (au démarrage, c'est BA.Boot qui l'affiche)
    if (BA.Shell && BA.Shell.ctx && BA.UI && BA.UI.toast) BA.UI.toast(BA.I18n.t("sync_lost"), 20000);
  }

  function schedulePush(ms) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, ms || 0);
  }

  async function push() {
    if (!backend) return;
    if (pushing) { pushAgain = true; return; }
    if (!pending.length) return;
    pushing = true;
    setSync("sending");
    try {
      for (let guard = 0; guard < 12 && pending.length; guard++) {
        if (histMissing) await reloadHist();
        if (archMissing) await reloadArch();
        if (partsMissing) await reloadParts();
        const batch = pending.slice();
        const sent = () => { pending = pending.filter(op => !batch.includes(op)); };
        const sp = doSplit();
        const st = stable(sp.main);
        const aRanger = partsToSave(sp);
        if (st === base.stable && sp.hist.sig === base.histSig && !archToSave(sp) && !aRanger.length) { sent(); break; }     // rien n'a changé
        // v5.38 : les parties rangées (alertes, journal par jour) EN PREMIER (avant « hist » qui ne garde plus les vieux
        // mouvements, et avant le présent : rien n'en sort qu'une fois rangé), avec contrôle de version ; refusée : relue,
        // réunie, puis on recommence
        let refus = null;
        for (const id of aRanger) {
          const rp = await backend.savePart(id, partsDb[id] ? partsDb[id].ver || 0 : 0, sp.parts[id]);
          if (!rp.ok) { refus = id; break; }
          partsDb[id] = { data: clone(sp.parts[id]), ver: rp.version, sig: sp.parts[id].sig };
        }
        if (refus) { await reloadPart(refus); continue; }
        if (sp.hist.sig !== base.histSig) { await backend.saveHist(sp.hist); histCache = sp.hist; base.histSig = sp.hist.sig; }
        // v5.36.3 : les archives AVANT le présent (le présent ne perd un Remplir qu'une fois celui-ci rangé), avec contrôle de version
        if (archToSave(sp)) {
          const ra = await backend.saveArch(base.archVer || 0, sp.arch);
          if (!ra.ok) { await reloadArch(); continue; }        // changées ailleurs entre-temps : réunies, puis on recommence
          archCache = sp.arch; base.archSig = sp.arch.sig; base.archVer = ra.version;
        }
        const r = await backend.saveMain(base.version, sp.main);
        if (r.ok) {
          const avant = { v: base.version, obj: baseObj }, nouv = JSON.parse(st);
          base = { version: r.version, stable: st, histSig: sp.hist.sig, archSig: base.archSig, archVer: base.archVer };
          ecrireDiff(avant, r.version, nouv, st);         // v5.38 : ce qui a changé, pour les autres appareils
          setBaseObj(r.version, nouv, st);
          Object.keys(partsDb).forEach(id => { if (!sp.parts[id]) delete partsDb[id]; });     // jours passés au-delà de 62 jours
          sent();
          orphan = null;
        } else {
          await rebase();          // un autre appareil a écrit : nos modifications sont refaites sur sa version
        }
      }
      // v5.38 : encore quelque chose à envoyer après tous les essais (écritures croisées en série) : on réessaie un peu plus tard
      if (pending.length) { schedulePush(retryMs); retryMs = Math.min(60000, retryMs * 2); } else retryMs = 2000;
      setSync(pending.length ? "sending" : "ok");
      writeCache();
    } catch (e) {
      console.warn("Envoi impossible :", e.message);
      setSync("offline", e.message);
      writeCache();
      schedulePush(retryMs);
      retryMs = Math.min(60000, retryMs * 2);
    } finally {
      pushing = false;
      if (pushAgain) { pushAgain = false; schedulePush(0); }
      else if (pullAgain) { pullAgain = false; pull(); }
    }
  }

  // v5.38 : parties rangées citées par une version de « main » : relues seulement si leur signature a changé (ou si elles
  // manquent), sinon reprises de ce que cet appareil sait de la base. Rend le contenu à remettre dans les données.
  async function lireParts(mainData) {
    const hp = mainData && mainData.hp && typeof mainData.hp === "object" ? mainData.hp : {};
    const ids = Object.keys(hp).filter(estPartie);
    const lire = ids.filter(id => partsMissing || !partsDb[id] || !partsDb[id].data || partsDb[id].sig !== hp[id]);
    const contenu = {};
    if (lire.length) {
      const rows = await backend.fetchParts(lire);
      lire.forEach(id => {
        const r = rows.find(x => x.id === id) || null, R = r ? r.data : null;
        const c = pickPart(id, R, hp[id], partsDb[id] ? partsDb[id].data : null, mainData.histRev || 0);
        if (c) contenu[id] = c;
        partsDb[id] = { data: R, ver: r ? Number(r.version) || 0 : 0, sig: R ? R.sig : null };
      });
    }
    ids.forEach(id => { if (!(id in contenu) && partsDb[id] && partsDb[id].data) contenu[id] = partsDb[id].data; });
    Object.keys(partsDb).forEach(id => { if (!(id in hp)) delete partsDb[id]; });     // plus citée (jour de plus de 62 jours)
    partsMissing = false;
    return contenu;
  }

  // v5.38 : au démarrage, jours du journal rangés dans la base mais que « main » ne cite pas (écriture interrompue entre une
  // partie et « main ») : repris (rien ne se perd) ; ils seront cités à la prochaine écriture. Une petite lecture (les noms).
  async function orphelins(mainData, contenu) {
    if (!backend.listParts) return;
    try {
      const hp = (mainData && mainData.hp) || {}, jMin = "j" + M.dayKey(Date.now() - JOURNAL_DAYS * DAY);
      const ids = (await backend.listParts()).filter(id => estJour(id) && id >= jMin && !(id in hp));
      if (!ids.length) return;
      const rows = await backend.fetchParts(ids);
      rows.forEach(r => {
        if (!r.data || !Array.isArray(r.data.e)) return;
        contenu[r.id] = pickPart(r.id, r.data, null, contenu[r.id] || null, mainData.histRev || 0);
        partsDb[r.id] = { data: r.data, ver: r.version, sig: r.data.sig };
      });
      console.warn("Journal : " + rows.length + " jour(s) rangé(s) repris");
    } catch (e) { console.warn("Journal : vérification des jours rangés impossible :", e.message); }
  }

  // Dernière version de la base + nos modifications pas encore envoyées
  async function rebase(vConnue) {
    const lu = await lireMain(vConnue);
    const row = lu.row;
    if (!row) throw new Error("données introuvables");
    const contenu = await lireParts(row.data);
    let hist = histCache;
    if (!hist || hist.sig !== row.data.h) hist = pickHist(await backend.fetchHist(), row.data.h, histCache);
    histCache = hist;
    // v5.36.3 : archives des Remplir relues seulement si ce présent en attend d'autres que celles qu'on a
    let arch = archCache;
    const want = row.data.ha, have = archCache ? archCache.sig : ARCH_VIDE;
    if (archMissing || (want !== undefined && want !== have)) {
      const ra = await backend.fetchArch();
      arch = pickArch(ra ? ra.data : null, want, archCache);
      base.archVer = ra ? ra.version : 0;
      base.archSig = ra && ra.data ? ra.data.sig : null;
      archMissing = false;
    }
    archCache = arch;
    const s = assemble(row.data, hist, arch, contenu);
    // déjà dans la base (envoyées, mais la réponse s'était perdue) : pas refaites
    const done = new Set(Array.isArray(row.data.applied) ? row.data.applied : []);
    pending = pending.filter(op => !done.has(op.first));
    if (orphan) { if (!done.has(orphan.first)) markLost(orphan.cache); orphan = null; }
    pending.forEach(op => runOp(s, op, true));
    state = s;
    base = { version: Number(row.version), stable: lu.st, histSig: hist ? hist.sig : null, archSig: base.archSig, archVer: base.archVer };
    setBaseObj(base.version, row.data, lu.st);
    histMissing = false;
    notify();
  }

  // Un autre appareil a écrit : on prend sa version (et on y refait nos modifications en attente)
  // v5.38 : une seule relecture à la fois (demandée pendant une autre : refaite juste après ; l'appelant attend celle en cours)
  let pullTimer = null, pullP = null, pullRepeat = false;
  function pull() {
    if (pullP) { pullRepeat = true; return pullP; }
    pullP = doPull().finally(() => { pullP = null; if (pullRepeat) { pullRepeat = false; pullSoon(); } });
    return pullP;
  }
  async function doPull() {
    if (!backend || !state) return;
    if (pushing) { pullAgain = true; return; }
    try {
      const v = await backend.version();
      // v5.29.2 : la base répond, donc le réseau est revenu. Avant, « Hors ligne » restait affiché tant qu'aucun autre appareil
      // n'avait écrit (une coupure de quelques secondes, téléphone en veille : le badge restait rouge toute la nuit)
      if (v <= base.version) {
        if (status.sync === "offline") { if (pending.length) schedulePush(0); else { setSync("ok"); writeCache(); } }
        return;
      }
      if (pushing) { pullAgain = true; return; }
      await rebase(v);
      writeCache();
      if (pending.length) schedulePush(0);
      setSync(pending.length ? "sending" : "ok");
    } catch (e) {
      console.warn("Lecture de la base impossible :", e.message);
      setSync("offline", e.message);
    }
  }
  // v5.38 : quand l'appli est cachée (autre onglet, téléphone en veille), rien n'est relu : la base est relue en revenant.
  // (les modifications faites ici partent quand même : l'envoi ne dépend pas de ceci)
  const pullSoon = () => { if (document.hidden) return; clearTimeout(pullTimer); pullTimer = setTimeout(pull, 300); };
  function listen() {
    backend.subscribe(pullSoon);
    setInterval(() => { if (!document.hidden) pull(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pullSoon(); });
    window.addEventListener("online", () => { pullSoon(); if (pending.length) schedulePush(0); });
  }

  // ================= BA.Store (même usage que dans la version test) =================
  const Store = {
    status() { return Object.assign({ pending: pending.length, version: base.version }, status); },   // v5.12 : version des données (page Technique)
    ready() { return !!state; },

    // Chargement au démarrage (après la connexion)
    async init() {
      backend = CLOUD ? Cloud : Local;
      const cache = await readCache();
      const cacheOk = cache && cache.main && cache.url === (CLOUD ? C.supabase.url : "local");
      let remote;
      try {
        remote = await chargerDepart();             // v5.38 : par les changements depuis la dernière visite si possible
      } catch (e) {
        if (e.setup) throw e;                               // table « ba_state » pas encore créée
        if (!cacheOk) throw e;                              // pas de réseau et rien sur cet appareil
        // réseau coupé : on repart de la copie de cet appareil
        histMissing = !cache.hist && "histSig" in cache;
        archMissing = !cache.arch && "archSig" in cache && cache.archSig !== ARCH_VIDE;     // v5.36.3
        // v5.38 : parties rangées : celles copiées sur cet appareil ; relues dans la base avant toute écriture
        partsHint = Object.keys((cache.main && cache.main.hp) || {}).filter(estPartie);
        partsMissing = partsHint.length > 0 || Object.keys(cache.partsData || {}).length > 0;
        state = assemble(cache.main, cache.hist || cache.histStale, cache.arch || cache.archStale, cache.partsData || {});
        try {                                              // v5.38 : copie exacte de « main » de cette version (pour ses changements)
          const b = CLOUD ? await IDB.get("base") : null;
          if (b && b.obj && Number(b.version) === Number(cache.version || 0) && empreinte(stable(b.obj)) === b.h) baseObj = b.obj;
        } catch (e2) { /* sans elle : « main » sera relu en entier */ }
        histCache = cache.hist || null;
        archCache = cache.arch || null;
        base = { version: cache.version || 0, stable: stable(cache.main), histSig: !cache.dirty && cache.hist ? cache.hist.sig : null,
          // ce que la BASE a (pas ce que cet appareil calcule) : sinon un Remplir que cet appareil trouve vieux, encore dans le
          // présent de la base, serait retiré du présent sans avoir été écrit aux archives
          archSig: typeof cache.archDbSig === "string" ? cache.archDbSig : null, archVer: Number(cache.archVer) || 0 };
        // modifications pas encore envoyées : elles partiront dès le retour du réseau. v5.25 : les ACTIONS gardées reprennent
        // leur place dans la file d'envoi (refaites sur la version de la base si un autre appareil a écrit entre-temps)
        if (cache.dirty) {
          const ops = Array.isArray(cache.ops) ? cache.ops : null;
          const known = ops ? ops.filter(o => o.desc && BA.Actions && typeof BA.Actions[o.desc.a] === "function") : [];
          if (ops && known.length === ops.length) known.forEach(o => pending.push({ fn: replayFn(o.desc), t: o.t, first: o.first, desc: o.desc }));
          else resumeDirty(cache);
        }
        setSync("offline", e.message);
        writeCache();
        listen();
        if (pending.length) schedulePush(retryMs);
        return state;
      }
      if (!remote.main) {
        // Premier démarrage de la v5 : reprise des données de la v3
        const s = CLOUD ? await fromV3() : emptyState();
        const sp = split(s);
        // v5.38 : parties rangées d'abord (aucune en principe au premier démarrage)
        for (const id of Object.keys(sp.parts)) {
          const rp = await backend.savePart(id, 0, sp.parts[id]);
          if (rp.ok) partsDb[id] = { data: clone(sp.parts[id]), ver: rp.version, sig: sp.parts[id].sig };
        }
        const created = await backend.create(sp.main, sp.hist);
        if (created) {
          state = s; histCache = sp.hist;
          const st1 = stable(sp.main);
          base = { version: 1, stable: st1, histSig: sp.hist.sig, archSig: null, archVer: 0 };
          setBaseObj(1, JSON.parse(st1), st1);
        } else {
          partsDb = {};
          remote = await backend.load();
        }
      }
      if (!state) {
        histCache = pickHist(remote.hist ? remote.hist.data : null, remote.main.data.h, cacheOk ? cache.hist : null);
        archCache = pickArch(remote.arch ? remote.arch.data : null, remote.main.data.ha, cacheOk ? cache.arch : null);     // v5.36.3
        // v5.38 : parties rangées : la copie de cet appareil si elle est celle de la base (même signature), sinon relues
        if (cacheOk && cache.parts && cache.partsData && !cache.partsMissing) {
          const hp0 = remote.main.data.hp || {};
          Object.keys(cache.partsData).forEach(id => {
            const c = cache.partsData[id], info = cache.parts[id] || {};
            if (c && c.sig === hp0[id] && info.db === hp0[id] && Number(info.ver) > 0) partsDb[id] = { data: c, ver: Number(info.ver), sig: c.sig };
          });
        }
        const contenu = await lireParts(remote.main.data);
        await orphelins(remote.main.data, contenu);
        state = assemble(remote.main.data, histCache, archCache, contenu);
        const st0 = remote.st || stable(remote.main.data);
        base = { version: Number(remote.main.version), stable: st0, histSig: remote.hist && remote.hist.data ? remote.hist.data.sig : null,
          archSig: remote.arch && remote.arch.data ? remote.arch.data.sig : null, archVer: remote.arch ? Number(remote.arch.version) || 0 : 0 };
        setBaseObj(base.version, remote.main.data, st0);
        // modifications faites hors ligne sur cet appareil (page fermée avant l'envoi)
        if (cacheOk && cache.dirty && cache.main) {
          if (Number(cache.version) === base.version) {          // personne n'a écrit depuis : on les envoie maintenant
            // v5.38 : parties rangées de cet appareil (avec ses changements), sinon celles de la base
            const loc = Object.assign({}, contenu, cache.partsData || {});
            state = assemble(cache.main, pickHist(cache.hist, cache.main.h, histCache), pickArch(cache.arch, cache.main.ha, archCache), loc);
            resumeDirty(cache);
          } else {
            // v5.25 : un autre appareil a écrit entre-temps : les ACTIONS gardées (Remplir, retrait, prix…) sont refaites sur
            // sa version (celles déjà arrivées dans la base ne sont pas refaites). Seulement s'il reste une modification
            // impossible à refaire (ou une copie d'une ancienne version de l'appli) : copie mise de côté, comme avant.
            const done = new Set(Array.isArray(remote.main.data.applied) ? remote.main.data.applied : []);
            const ops = (Array.isArray(cache.ops) ? cache.ops : []).filter(o => !done.has(o.first));
            const known = ops.filter(o => o.desc && BA.Actions && typeof BA.Actions[o.desc.a] === "function");
            known.forEach(o => { const op = { fn: replayFn(o.desc), t: o.t, first: o.first, desc: o.desc }; runOp(state, op, true); pending.push(op); });
            if (!Array.isArray(cache.ops) || known.length < ops.length) markLost(cache);
            if (known.length) status.replayed = known.length;
          }
        }
      }
      setSync(pending.length ? "sending" : "ok");
      writeCache();
      listen();
      if (pending.length) schedulePush(0);
      return state;
    },

    get() {
      if (state) {
        state.now = Date.now();
        if (BA.Live && BA.Live.derive) BA.Live.derive(state);
      }
      return state;
    },

    // Lecture-modification : fait tout de suite sur cet appareil, puis envoyé
    // meta.derived : modification recalculée toute seule (entretien, relevés des boîtiers, porte…) : pas à refaire après un redémarrage
    update(fn, silent, meta) {
      if (replayInto) return fn(replayInto);                 // v5.25 : action refaite après un redémarrage
      if (!state) throw new Error("Données pas encore chargées.");
      const op = { fn, t: Date.now(), first: newBlock(), derived: !!(meta && meta.derived) };
      if (track) { if (!track.used) { op.desc = track.desc; track.used = true; } else op.part = true; }
      const res = runOp(state, op);
      if (BA.Live && BA.Live.derive) BA.Live.derive(state);
      pending.push(op);
      writeCache();
      if (!silent) notify();
      schedulePush(0);
      return res;
    },

    // v5.25 : BA.Actions passe ici : la modification faite par l'action garde son nom et ses valeurs
    track(name, args, run) {
      if (replayInto) return run();
      let desc = null;
      try { desc = { a: name, args: JSON.parse(JSON.stringify(args)) }; } catch (e) { /* valeurs impossibles à garder */ }
      const prev = track; track = desc ? { desc, used: false } : null;
      try { return run(); } finally { track = prev; }
    },
    replaying: () => !!replayInto,
    // v5.38 : « Se déconnecter » efface la copie gardée sur cet appareil (ventes, stock, historique) : un ordinateur partagé
    // ne garde rien de lisible. Le mode local (sans Supabase) garde ses données : c'est sa seule base.
    async effacerCopie() {
      if (!CLOUD) return false;
      try {
        Object.keys(localStorage).filter(k => k.indexOf(LKEY) === 0 && k !== LKEY + "-cnt" && k !== LOCAL_DB).forEach(k => localStorage.removeItem(k));
      } catch (e) { /* stockage indisponible */ }
      await IDB.clear();
      return true;
    },
    subscribe(f) { subs.push(f); },
    // Redessiner sans rien changer (heure, « il y a … »)
    ping() { if (state) { state.now = Date.now(); notify(); } },
    // Pour les tests et le bouton « Actualiser »
    pull,
    flush() { return push(); },
    pendingCount() { return pending.length; },

    // utilisés par la connexion RS232 et la reprise des données
    newMachine, regionOf, typeFromName, startEvents,
    _split: split, _stable: stable, SetupError,
    // v5.36.3 : pour les essais (archives des Remplir)
    _assemble: assemble, _mergeIts: mergeIts, _pickArch: pickArch, ARCH_VIDE, IT_KEEP_DAYS,
    // v5.38 : pour les essais (parties rangées)
    _merge3: merge3, _pickPart: pickPart, _parts: () => ({ db: JSON.parse(JSON.stringify(partsDb)), missing: partsMissing }), EV_KEEP_DAYS,
    _diffVal: diffVal, _appliquer: appliquer, _empreinte: empreinte, diffStats: () => Object.assign({ off: diffsOff }, diffStats),
    _arch: () => ({ sig: base.archSig, ver: base.archVer, missing: archMissing, cache: archCache ? archCache.sig : null })
  };

  BA.Store = Store;
})();

export const APP = globalThis.BA;
