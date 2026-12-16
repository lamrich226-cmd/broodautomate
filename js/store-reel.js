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
  // conf (v5.39.7) : ce que la base a CONFIRMÉ (historique lu / écrit et confirmé, dernier présent confirmé). Avec conf, un jour passé
  // va dans « hist » avec sa valeur CONFIRMÉE (jamais une modification pas encore confirmée : refaite après un conflit, elle comptait
  // deux fois), et un jour passé modifié ici (différent de l'historique confirmé : relevé traité plus de 2 jours après, action faite
  // hors ligne envoyée plus tard…) voyage AUSSI dans le présent — écrit d'un coup, avec contrôle de version — jusqu'à ce que
  // l'historique écrit le contienne (au changement de jour suivant). Avant : il n'était jamais envoyé. Sans conf : comme avant.
  function split(s, archBase, partsBase, conf) {
    const cut = M.dayKey(s.now - 2 * DAY), recent = {}, hist = {};
    const hb = conf && conf.hist && conf.hist.days ? conf.hist.days : null, mb = conf && conf.main && conf.main.daily ? conf.main.daily : null;
    Object.keys(s.daily).forEach(k => {
      if (k >= cut) { recent[k] = s.daily[k]; return; }
      if (!hb) { hist[k] = s.daily[k]; return; }
      const c = (mb && mb[k]) || hb[k];
      if (c) hist[k] = c;
      if (!hb[k] || stable(hb[k]) !== stable(s.daily[k])) recent[k] = s.daily[k];
    });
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
    // v5.39.7 : jours passés COPIÉS (avant : mêmes objets que « histCache » : une modification d'un vieux jour changeait aussi la copie de la
    // base gardée par l'appareil ; relue après un conflit, elle contenait déjà la modification, refaite une 2e fois : comptée deux fois)
    if (hist && hist.days) o.daily = Object.assign({}, clone(hist.days), o.daily);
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
    async fetchHist() { const r = await this.fetchHistRow(); return r ? r.data : null; },
    // v5.39.7 : contenu ET version lus ensemble (la version sert à l'écriture avec contrôle)
    async fetchHistRow() { const r = this.check(await this.sb().from("ba_state").select("id, version, data").eq("id", "hist").maybeSingle()); return r ? { data: r.data, version: Number(r.version) || 0 } : null; },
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
    // v5.39.7 : écrit seulement si personne ne l'a changé depuis la version « version » (comme les archives) ; { ok, version }
    async saveHist(version, hist) {
      const now = new Date().toISOString();
      if (!version) {
        const res = await this.sb().from("ba_state").insert({ id: "hist", version: 1, data: hist, updated_at: now, updated_by: String(tag) });
        if (res.error) {
          if (res.error.code === "23505" || /duplicate|unique/i.test(res.error.message || "")) return { ok: false };
          this.check(res);
        }
        return { ok: true, version: 1 };
      }
      const rows = this.check(await this.sb().from("ba_state")
        .update({ data: hist, version: version + 1, updated_at: now, updated_by: String(tag) })
        .eq("id", "hist").eq("version", version).select("version")) || [];
      return rows.length === 1 ? { ok: true, version: Number(rows[0].version) } : { ok: false };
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
    async fetchHistRow() { const d = this.read(); return d && d.hist ? { data: d.hist, version: d.histVer || 1 } : null; },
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
    async saveHist(version, hist) {
      const d = this.read() || { version: 0 };
      if ((d.hist ? d.histVer || 1 : 0) !== (version || 0)) return { ok: false };
      d.hist = hist; d.histVer = (version || 0) + 1;
      if (!lsSet(LOCAL_DB, d)) throw new Error("plus de place dans le navigateur");
      return { ok: true, version: d.histVer };
    },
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
  // v5.39.7 : histCache = l'historique CONFIRMÉ (lu dans la base, ou écrit puis confirmé par le présent), toujours une COPIE (jamais
  // les objets de « state ») ; histVer = version de la ligne « hist » lue ou écrite (écriture avec contrôle de version) ;
  // histForce = relire « hist » au prochain rebase (écriture refusée : quelqu'un l'a changé)
  let histVer = 0, histForce = false;
  function setHistCache(h) { histCache = h ? clone(h) : null; }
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
  const doSplit = () => split(state, archCache, partsBase(), { hist: histCache, main: baseObj });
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
    const hr = await backend.fetchHistRow(), h = hr ? hr.data : null;
    if (h) {
      const sp = doSplit();
      state = assemble(sp.main, pickHist(h, null, sp.hist), sp.arch, sp.parts);
      setHistCache(h); histVer = hr.version;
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
    // v5.39.7 : une relecture de la base en cours (pull) est attendue : avant, l'envoi pouvait démarrer pendant qu'elle relisait, et
    // les deux relectures (« rebase ») mélangeaient l'état (ex. version de « hist » de l'une avec le contenu de l'autre)
    if (pullP) {
      try { await pullP; } catch (e) { /* elle gère ses erreurs */ }
      if (pushing) { pushAgain = true; return; }
      if (!pending.length) return;
    }
    pushing = true;
    setSync("sending");
    let histAttente = null;                                // v5.39.7 : « hist » écrit, pas encore confirmé par le présent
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
        // v5.39.7 : « hist » (les jours passés). Avant : écrit sans contrôle, avant le présent ; un appareil resté endormi pendant un
        // changement de jour renvoyait sa vieille copie (correction faite ailleurs défaite, ventes du soir d'un jour remplacées).
        // Maintenant : (1) si la base a changé depuis notre dernière lecture, on la relit d'abord (nos modifications sont refaites
        // dessus) — une petite requête, seulement quand « hist » change (≈ une fois par jour et par appareil) ; (2) écrit avec contrôle
        // de version (refusé si un autre appareil l'a changé entre-temps : relu, puis on recommence) ; (3) il ne contient que des
        // valeurs confirmées (voir split) ; (4) il devient « l'historique confirmé » de cet appareil quand le présent qui le cite est écrit.
        if (sp.hist.sig !== base.histSig) {
          const vBase = await backend.version();
          if (vBase > base.version) { histAttente = null; await rebase(vBase); continue; }
          const rh = await backend.saveHist(histVer, sp.hist);
          if (!rh.ok) { histForce = true; histAttente = null; await rebase(); continue; }
          histVer = rh.version; histAttente = sp.hist; base.histSig = sp.hist.sig;
        }
        // v5.36.3 : les archives AVANT le présent (le présent ne perd un Remplir qu'une fois celui-ci rangé), avec contrôle de version
        if (archToSave(sp)) {
          const ra = await backend.saveArch(base.archVer || 0, sp.arch);
          if (!ra.ok) { await reloadArch(); continue; }        // changées ailleurs entre-temps : réunies, puis on recommence
          archCache = sp.arch; base.archSig = sp.arch.sig; base.archVer = ra.version;
        }
        const r = await backend.saveMain(base.version, sp.main);
        if (r.ok) {
          if (histAttente) { setHistCache(histAttente); histAttente = null; }        // v5.39.7 : l'historique écrit est maintenant confirmé
          const avant = { v: base.version, obj: baseObj }, nouv = JSON.parse(st);
          base = { version: r.version, stable: st, histSig: sp.hist.sig, archSig: base.archSig, archVer: base.archVer };
          ecrireDiff(avant, r.version, nouv, st);         // v5.38 : ce qui a changé, pour les autres appareils
          setBaseObj(r.version, nouv, st);
          Object.keys(partsDb).forEach(id => { if (!sp.parts[id]) delete partsDb[id]; });     // jours passés au-delà de 62 jours
          sent();
          orphan = null;
        } else {
          histAttente = null;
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
    if (histForce || !hist || hist.sig !== row.data.h) {
      const hr = await backend.fetchHistRow();
      hist = pickHist(hr ? hr.data : null, row.data.h, histCache);
      histVer = hr ? hr.version : 0; histForce = false;
    }
    setHistCache(hist);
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
        setHistCache(cache.hist || null);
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
          state = s; setHistCache(sp.hist); histVer = 1;
          const st1 = stable(sp.main);
          base = { version: 1, stable: st1, histSig: sp.hist.sig, archSig: null, archVer: 0 };
          setBaseObj(1, JSON.parse(st1), st1);
        } else {
          partsDb = {};
          remote = await backend.load();
        }
      }
      if (!state) {
        setHistCache(pickHist(remote.hist ? remote.hist.data : null, remote.main.data.h, cacheOk ? cache.hist : null));
        histVer = remote.hist ? Number(remote.hist.version) || 0 : 0;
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
