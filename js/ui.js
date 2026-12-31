// ============================================================
// BROODAUTOMATE v5 — Interface commune (BA.UI, BA.Shell)
// (reprise de la version test 4.8.1 ; changements v5 marqués « v5 »)
// Utilisée par l'admin (index.html) et l'opérateur (operateur.html).
// Même design que Broodautomate. L'opérateur ne voit jamais
// les ventes ni le chiffre d'affaires.
// ============================================================

window.BA = window.BA || {};

(function () {
  const M = BA.Model;
  const t = (k, v) => BA.I18n.t(k, v);
  const $ = sel => document.querySelector(sel);
  const pad = M.pad;

  // ---------------- Formats ----------------
  const LOC = { fr: "fr-BE", nl: "nl-BE", en: "en-GB" };
  const loc = () => LOC[BA.I18n.lang] || "fr-BE";
  const F = {
    esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); },
    time(ms) { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); },
    clock(ms) { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()); },
    dt(ms) { const d = new Date(ms); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); },
    date(ms) { const d = new Date(ms); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); },
    dayLong(ms) { return new Date(ms).toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" }); },
    // jour de semaine court + date : « mer. 28/10 »
    dayShort(ms) { const d = new Date(ms); return d.toLocaleDateString(loc(), { weekday: "short" }) + " " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1); },
    wdLong(i) { return new Date(2026, 0, 4 + i, 12).toLocaleDateString(loc(), { weekday: "long" }); },
    wdName(i) { return new Date(2026, 0, 4 + i, 12).toLocaleDateString(loc(), { weekday: "short" }); },   // 0 = dimanche
    key(k) { const p = String(k).split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : k; },
    keyShort(k) { const p = String(k).split("-"); return p.length === 3 ? p[2] + "/" + p[1] : k; },
    signed(v) { const r = Math.round(v); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r) + " %"; },
    age(ms) {
      ms = Math.max(0, ms);
      if (ms < M.H) return Math.floor(ms / M.MIN) + " min";
      return Math.floor(ms / M.H) + " h " + pad(Math.floor(ms % M.H / M.MIN));
    },
    // v5.39 : fenêtre d'une coupure de courant, même règle que la notification (fonction « ingest », fenetreCoupure) : à la seconde si
    // elle fait moins d'1 h, sinon à la minute ; début arrondi vers le bas, fin vers le haut (la vraie coupure est DANS la fenêtre, et
    // la durée « au plus » est l'écart des heures affichées) ; la date de la fin seulement si ce n'est pas le même jour
    cutWin(dep, ret) {
      const fen = u => { const a = Math.floor(dep / u) * u; return { u, a, b: Math.max(a + u, Math.ceil(ret / u) * u) }; };
      let w = fen(1000);
      if (w.b - w.a >= M.H) w = fen(M.MIN);
      const sec = w.u === 1000, h = sec ? F.clock : F.time, j = ms => { const d = new Date(ms); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); };
      const s = Math.round((w.b - w.a) / 1000), m = Math.floor(s / 60);
      return { dep: j(w.a) + " " + h(w.a), ret: M.dayKey(w.a) === M.dayKey(w.b) ? h(w.b) : j(w.b) + " " + h(w.b),
        dur: sec ? (m ? m + " min " + pad(s % 60) + " s" : s + " s") : Math.floor(m / 60) + " h " + pad(m % 60) };
    },
    countdown(ms) { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return pad(Math.floor(s / 60)) + ":" + pad(s % 60); },
    eur(v) { return Number(v || 0).toLocaleString(loc(), { style: "currency", currency: "EUR" }); },
    num(v, d) { return Number(v || 0).toLocaleString(loc(), { maximumFractionDigits: d == null ? 0 : d }); },
    pct(v) { return Number(v || 0).toLocaleString(loc(), { maximumFractionDigits: 1 }) + " %"; },
    toInput(ms) { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); },
    fromInput(v) { const ms = new Date(v).getTime(); return isNaN(ms) ? null : ms; }
  };
  const E = F.esc;

  // Nom d'un type de pain : traduction des types de base, sinon le nom écrit par l'utilisateur
  const prodText = type => {
    const k = "prod_" + type, v = t(k);
    if (v !== k) return v;
    return M.customName(BA.Store.get(), type) || String(type);
  };
  const prod = type => F.esc(prodText(type));
  // v5.34.5 : nom du pain au milieu d'une phrase (« Plus de pain gris ») : pour les pains de base, 1re lettre en minuscule
  // (sauf un sigle : « MAYA-brood ») ; un nom écrit par l'utilisateur (« Multiduvel ») reste tel quel
  const prodLow = type => {
    const k = "prod_" + type, v = t(k);
    if (v === k) return prodText(type);
    return /^\p{Lu}\p{Ll}/u.test(v) ? v.charAt(0).toLowerCase() + v.slice(1) : v;
  };
  // v5.34.5 : puce « Plus de : pain gris, pain MAYA » (stats d'une machine), vide si aucun pain ne manque
  const typesOutChip = x => x && x.typesOut && x.typesOut.length ? `<span class="chip c-empty">${t("chip_types_out", { list: x.typesOut.map(ty => F.esc(prodLow(ty))).join(", ") })}</span>` : "";
  // ---------- v5.11 : icônes du menu, des onglets et des titres (SVG, même trait partout — design de la version test 4.8.6) ----------
  const SVG = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const NAV_ICONS = {
    dashboard: SVG('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    details: SVG('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h4"/>'),
    products: SVG('<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
    order: SVG('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.4 11h11l2-8H6.5"/>'),
    stats: SVG('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    history: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    alerts: SVG('<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5M12 18h.01"/>'),
    rs232: SVG('<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8zM12 18v4"/>'),
    // v5.12 : page Technique (écran de diagnostic : un tracé de mesure sur un moniteur)
    technique: SVG('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M6.5 11H9l1.5-3 2.5 6 1.5-3h3"/><path d="M9 21h6M12 17v4"/>'),
    settings: SVG('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    missions: SVG('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 14l2 2 4-4"/>'),
    todo: SVG('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 14l2 2 4-4"/>'),
    fill: SVG('<path d="M3 10h18l-2 10H5L3 10z"/><path d="M8 10l4-6 4 6M9.5 14v3M14.5 14v3"/>'),
    more: SVG('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    menu: SVG('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    logout: SVG('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5M15 12H4"/>'),
    bell: SVG('<path d="M18 16v-5a6 6 0 0 0-12 0v5l-2 2h16z"/><path d="M10 21a2 2 0 0 0 4 0"/>')
  };
  const BRAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15c0-4.2 3.2-7.5 8-7.5s8 3.3 8 7.5v2.5H4V15z"/><path d="M9 12.2l.9 2M12.8 11.5l.9 2M16 13l.7 1.4"/></svg>';
  // Titre de la page : l'émoji du début est remplacé par l'icône du menu (même trait partout)
  const EMOJI_START = /^[\p{Extended_Pictographic}️‍\s]+/u;
  function decorateTitle(el, viewId) {
    const h = el && el.querySelector("h2");
    if (!h || h.querySelector(".h-ic") || !NAV_ICONS[viewId]) return;
    const first = h.firstChild;
    if (first && first.nodeType === 3) first.nodeValue = first.nodeValue.replace(EMOJI_START, "");
    const ic = document.createElement("span"); ic.className = "h-ic"; ic.innerHTML = NAV_ICONS[viewId];
    h.insertBefore(ic, h.firstChild);
  }

  const ICON = { door: "🚪", power: "⚡", empty: "🔴", error: "⛔", remove: "🟠", low: "🟡", ok: "🟢", offline: "⚪" };
  const pill = st => `<span class="pill st-${st}">${t("st_" + st)}</span>`;
  // v5 : température lue sur la machine (inconnue tant qu'aucun relevé n'est arrivé)
  const hasTemp = m => m.temp != null && m.temp !== "" && isFinite(m.temp);
  const tempBadOf = (s, m) => hasTemp(m) && (m.temp > s.settings.tempMax || m.temp < s.settings.tempMin);
  const tempTxt = m => hasTemp(m) ? F.num(m.temp, 1) + " °C" : "— °C";
  // v5 : plus de « vente dans mm:ss » (simulateur) : heure des dernières données reçues
  // v5.1 : + état du boîtier 4G (« 📡 4G 04:19 » = dernier signe de vie)
  const boxTag = m => BA.Boitiers ? F.esc(BA.Boitiers.tag(m)) : "";
  const seenTxt = (s, m) => (m.lastSeen ? t("foot_seen", { d: (M.dayKey(m.lastSeen) === M.dayKey(s.now) ? "" : F.dt(m.lastSeen).slice(0, 5) + " ") + F.time(m.lastSeen) }) : t("foot_never")) + boxTag(m);

  // ---------------- Fenêtre de confirmation (suppressions, réinitialisation) ----------------
  // o = { title, html, ok, cancel, danger, onOk } — Échap, « Annuler » ou un clic à côté ferment sans rien faire.
  function confirmDialog(o) {
    const root = document.getElementById("modal-root");
    const back = document.activeElement;
    const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => {
      document.removeEventListener("keydown", key, true);
      root.innerHTML = "";
      if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
    };
    root.innerHTML = `<div class="modal-back dlg-back"><div class="modal dlg-modal" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title">
      <div class="modal-head"><h2 id="dlg-title">${o.title}</h2></div>
      <div class="dlg-body">${o.html || ""}</div>
      <div class="wz-actions">
        <button class="btn big ${o.danger ? "btn-danger" : ""}" id="dlg-ok">${o.ok}</button>
        <button class="btn big secondary" id="dlg-cancel">${o.cancel || t("btn_cancel_short")}</button>
      </div></div></div>`;
    document.addEventListener("keydown", key, true);
    root.querySelector("#dlg-cancel").onclick = close;
    root.querySelector(".dlg-back").onclick = e => { if (e.target.classList.contains("dlg-back")) close(); };
    root.querySelector("#dlg-ok").onclick = () => { close(); o.onOk(); };
    root.querySelector("#dlg-cancel").focus();
  }

  // ---------------- Redessiner sans perdre un clic ----------------
  // Quand on quitte une case en cliquant sur un bouton, la case enregistre (et redessinait l'écran) AVANT
  // que le clic soit terminé : le bouton était remplacé sous la souris et le clic était perdu.
  // afterClick(fn) : tout de suite si aucun bouton de souris n'est enfoncé, sinon juste après le clic.
  function afterClick(fn) {
    const u = BA.Shell && BA.Shell.ui;
    if (!u || !u.down) { fn(); return; }
    let done = false, timer = setTimeout(() => run(), 10000);
    const run = () => {
      if (done) return; done = true; clearTimeout(timer);
      document.removeEventListener("click", onClick, true); document.removeEventListener("pointerup", onUp, true);
      fn();
    };
    const onClick = () => setTimeout(run, 0);                 // après les actions du clic
    const onUp = () => { clearTimeout(timer); timer = setTimeout(run, 400); };   // relâché sans clic (glissé)
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerup", onUp, true);
  }

  // ---------------- Case date/heure ----------------
  // Choix dans le calendrier : enregistré tout de suite. Au clavier : quand on quitte la case ou avec Entrée
  // (sinon chaque chiffre tapé enregistrait une date incomplète et la case se fermait).
  function dateInput(inp, fn) {
    let typing = false, last = inp.value;
    const commit = () => { typing = false; if (inp.value && inp.value !== last) { last = inp.value; inp.defaultValue = inp.value; fn(inp.value); } };
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key !== "Tab" && e.key !== "Shift") typing = true; });
    inp.addEventListener("change", () => { if (!typing) commit(); });
    inp.addEventListener("blur", commit);
  }

  // ================= VUES COMMUNES =================

  // ---------- Dashboard ----------
  function summaryCards(s, list, admin) {
    const doors = list.filter(o => o.m.door).length;
    // v5.11 : une machine hors ligne dont le stock est à 0 compte aussi comme vide (comme dans « À faire aujourd'hui »)
    const empties = list.filter(o => o.x.st === "empty" || (o.x.st === "offline" && o.x.cap > 0 && o.x.pct <= s.settings.emptyPct)).length;
    const remove = list.reduce((a, o) => a + o.x.toRemove, 0);
    const stock = list.reduce((a, o) => a + o.x.total, 0);
    const online = list.filter(o => o.m.online).length;
    const today = s.daily[M.dayKey(s.now)] || {};
    const sold = Object.values(today).reduce((a, r) => a + r.s, 0);
    const rev = Object.values(today).reduce((a, r) => a + r.r, 0);
    const cards = [
      [!list.length ? "" : online === list.length ? "ok" : online ? "remove" : "empty", t("sum_online"), online + "/" + list.length, "", "signal"],   // v5.11 : couleur selon le nombre en ligne
      ["door", t("sum_door"), doors, doors ? list.filter(o => o.m.door).map(o => "#" + o.m.num).join(" ") : "", "door"],
      ["empty", t("sum_empty"), empties, "", "empty"],
      ["remove", t("sum_remove"), remove, "", "hourglass"],
      ["", t("sum_stock"), stock, "", "bread"]
    ];
    if (admin) cards.push(["", t("sum_sales_today"), sold, "", "receipt"], ["", t("sum_rev_today"), F.eur(rev), "", "euro"]);
    // v5.34 : une icône par chiffre (même trait que le menu) ; un chiffre à 0 reste neutre (pas de rouge pour « 0 machine vide »)
    const ic = k => BA.Icons ? `<span class="stat-ic" aria-hidden="true">${BA.Icons.get(k)}</span>` : "";
    return `<div class="cards summary-cards">${cards.map(([c, l, v, x, k]) =>
      `<div class="card stat ${c && !(v === 0 && c !== "ok") ? "c-" + c : ""}"><div class="stat-top"><div class="label">${l}</div>${ic(k)}</div><div class="value">${v}</div>${x ? `<div class="petit door-nums">${E(x)}</div>` : ""}</div>`).join("")}</div>`;
  }

  function machineCard(s, m, x, admin) {
    const chips = [];
    if (x.toRemove) chips.push(`<span class="chip c-remove">🟠 ${t("chip_remove", { n: x.toRemove })}</span>`);
    if (x.mandatory) chips.push(`<span class="chip c-must" title="${E(t("kept_invalid_tip"))}">${t("chip_must", { n: x.mandatory })}</span>`);
    if (x.keptOnce) chips.push(`<span class="chip c-kept" title="${E(t("kept_next"))}">${t("chip_kept", { n: x.keptOnce })}</span>`);
    // v5.34.5 : le pain qui manque (« Plus de : pain gris ») au lieu du nombre de sélections vides
    if (x.typesOut && x.typesOut.length) chips.push(typesOutChip(x));
    if (x.oldest !== null) chips.push(`<span class="chip">${t("chip_oldest")} ${F.age(s.now - x.oldest)}</span>`);
    chips.push(`<span class="chip ${tempBadOf(s, m) ? "c-error" : ""}">🌡 ${tempTxt(m)}</span>`);
    let left;
    if (!m.online) left = seenTxt(s, m);                     // v5.11 : hors ligne → dernières données + état du boîtier (mode essai, machine pas lue…)
    else if (m.door) left = t("foot_door") + boxTag(m);
    else if (m.power) left = t("foot_power") + boxTag(m);
    else if (x.total === 0) left = t("foot_empty") + boxTag(m);
    else left = seenTxt(s, m);
    const today = (s.daily[M.dayKey(s.now)] || {})[m.num];
    const right = admin ? `🧾 ${today ? today.s : 0} · ${F.eur(today ? today.r : 0)}` : (m.online ? "🟢 " + t("online") : "⚪ " + t("offline"));   // v5 : état réel
    return `<div class="card carte-machine st-${x.st}" tabindex="0" role="button" data-machine="${m.num}">
      ${m.door ? `<div class="door-banner">🚪 ${t("door_banner")}${m.doorAt ? " · " + t("door_since", { d: F.age(Math.max(0, s.now - m.doorAt)) }) : ""}</div>` : ""}
      ${fullBtn(m)}<div class="cm-top"><span class="cm-num">#${m.num}</span>${pill(x.st)}</div>
      <div class="cm-addr"><div>${E(m.street)}</div><div class="petit">${E(m.city)}</div></div>
      <div class="gauge"><span style="width:${x.pct}%"></span></div>
      <div class="cm-row"><span>${x.total}/${x.cap} ${t("breads")}</span><span>${x.pct} %</span></div>
      <div class="chips">${chips.join("")}</div>
      ${BA.MachineView && BA.MachineView.on() ? BA.MachineView.grid(s, m, { compact: true }) : ""}
      <div class="cm-foot"><span>${left}</span><span>${right}</span></div>
    </div>`;
  }

  // v5.24 (design-test) : le Dashboard peut aussi se lire en liste (une ligne par machine, comme « Détails » dans l'explorateur Windows)
  const dashLayout = () => { try { return localStorage.getItem("ba_dash_layout") === "list" ? "list" : "cards"; } catch (e) { return "cards"; } };

  // v5.27 : petit bouton ⛶ dans le coin d'une machine : plein écran direct (le reste de la carte ouvre « Détails », comme avant)
  const fullBtn = m => BA.MachineView && BA.MachineView.on() ? `<button type="button" class="cm-full" data-mv-open="${m.num}" title="${E(t("vm_full_on"))}" aria-label="${E(t("vm_full_on"))} #${m.num}">⛶</button>` : "";

  function machineRow(s, m, x, admin) {
    const M2 = BA.MachineView && BA.MachineView.on();
    const today = (s.daily[M.dayKey(s.now)] || {})[m.num];
    const alerts = [];
    if (m.door) alerts.push("🚪 " + t("door_banner"));
    if (x.toRemove) alerts.push("🟠 " + t("chip_remove", { n: x.toRemove }));
    if (x.mandatory) alerts.push(t("chip_must", { n: x.mandatory }));
    if (x.keptOnce) alerts.push(t("chip_kept", { n: x.keptOnce }));
    const last = !m.online ? seenTxt(s, m) : m.door ? t("foot_door") : m.power ? t("foot_power") : x.total === 0 ? t("foot_empty") : seenTxt(s, m);
    return `<tr class="ligne-machine st-${x.st}" tabindex="0" role="button" data-machine="${m.num}">
      <td class="lm-num">#${m.num}${fullBtn(m)}</td>
      <td class="lm-addr"><div>${E(m.street)}</div><div class="petit">${E(m.city)}</div></td>
      <td class="lm-st">${pill(x.st)}</td>
      <td class="lm-stock"><b>${x.total}/${x.cap}</b> <span class="petit">${x.pct} %</span><div class="gauge"><span style="width:${x.pct}%"></span></div></td>
      ${M2 ? `<td class="lm-sels">${BA.MachineView.grid(s, m, { compact: true })}</td>` : ""}
      <td class="lm-al">${alerts.length ? alerts.map(a => `<div class="petit">${a}</div>`).join("") : "—"}</td>
      <td class="lm-old">${x.oldest !== null ? F.age(s.now - x.oldest) : "—"}</td>
      <td class="lm-temp ${tempBadOf(s, m) ? "c-error-t" : ""}">🌡 ${tempTxt(m)}</td>
      <td class="lm-info petit">${last}</td>
      <td class="lm-sales">${admin ? `🧾 ${today ? today.s : 0} · ${F.eur(today ? today.r : 0)}` : (m.online ? "🟢 " + t("online") : "⚪ " + t("offline"))}</td></tr>`;
  }
  function machineList(s, shown, admin) {
    const M2 = BA.MachineView && BA.MachineView.on();
    return `<div class="table-scroll"><table class="machines-list">
      <thead><tr><th>${t("ml_machine")}</th><th>${t("ml_address")}</th><th>${t("lbl_status")}</th><th>${t("lbl_fill")}</th>${M2 ? `<th>${t("ml_drawers")}</th>` : ""}<th>${t("ml_alerts")}</th><th>${t("chip_oldest")}</th><th>${t("lbl_temp")}</th><th>${t("ml_info")}</th><th>${admin ? t("lbl_sales_today") : t("ml_state")}</th></tr></thead>
      <tbody>${shown.map(o => machineRow(s, o.m, o.x, admin)).join("")}</tbody></table></div>`;
  }

  function renderDashboard(el, ctx) {
    const s = BA.Store.get();
    if (!el.querySelector("#dash-body")) {
      el.innerHTML = `
        <h2>🌍 ${t("nav_dashboard")}</h2>
        <div id="dash-sum"></div>
        <div id="dash-bx"></div>
        <div class="toolbar dash-tools">
          <input id="dash-search" class="search" type="search" data-live="1" autocomplete="off" placeholder="${E(t("search_ph"))}">
          <div class="view-opts">
            <div class="seg dash-layout" role="group" aria-label="${E(t("ml_layout_aria"))}"></div>
            ${BA.MachineView ? BA.MachineView.modeSwitch() : ""}
            <div class="seg dash-sel" role="group" aria-label="${E(t("ss_aria"))}"></div>
          </div>
        </div>
        <div class="legend legend-quiet no-phone">${["door", "empty", "error", "remove", "low", "ok"].map(pill).join("")}</div>
        <div id="dash-body"></div>`;
      el.querySelector("#dash-search").addEventListener("input", () => renderDashboard(el, ctx));
      el.querySelector(".dash-layout").addEventListener("click", e => {
        const b = e.target.closest("[data-dl]"); if (!b) return;
        try { localStorage.setItem("ba_dash_layout", b.dataset.dl); } catch (x) { /* préférence non gardée */ }
        renderDashboard(el, ctx);
      });
      el.querySelector(".dash-sel").addEventListener("click", e => {      // v5.32 : style du numéro « Sel » sur les cases du Dashboard
        const b = e.target.closest("[data-ss]"); if (!b) return;
        BA.MachineView.setSelStyle(b.dataset.ss);
        renderDashboard(el, ctx);
      });
      // v4.8.9 : lignes « À faire aujourd'hui » (admin) — un seul écouteur, le bloc est redessiné chaque seconde
      el.querySelector("#dash-sum").addEventListener("click", e => {
        const b = e.target.closest("[data-todo]");
        if (b && BA.Insights) BA.Insights.todoGo(b.dataset.todo, b.dataset.num);
      });
    }
    const q = (el.querySelector("#dash-search").value || "").trim().toLowerCase();
    const all = s.machines.map(m => ({ m, x: M.stats(s, m) }));
    el.querySelector("#dash-sum").innerHTML = (ctx.admin && BA.Insights ? BA.Insights.todoHtml(s, all) : "") + summaryCards(s, all, ctx.admin);
    // v5.3 : « Lire toutes les machines » (admin, boîtiers 4G)
    el.querySelector("#dash-bx").innerHTML = ctx.admin && BA.Boitiers && BA.Boitiers.allCard ? BA.Boitiers.allCard() : "";
    const shown = all
      .filter(({ m }) => !q || String(m.num).includes(q) || m.street.toLowerCase().includes(q) || m.city.toLowerCase().includes(q))
      .sort((a, b) => M.RANK[a.x.st] - M.RANK[b.x.st] || a.x.pct - b.x.pct || a.m.num - b.m.num);
    const lay = dashLayout();
    el.querySelector(".dash-layout").innerHTML = ["cards", "list"].map(v => `<button type="button" data-dl="${v}" class="${lay === v ? "active" : ""}" aria-pressed="${lay === v}">${v === "cards" ? "▦ " + t("ml_cards") : "☰ " + t("ml_list")}</button>`).join("");
    const MVw = BA.MachineView, ss = MVw ? MVw.selStyle() : "bloc", showSS = !!MVw && MVw.on() && lay !== "list";
    el.querySelector(".dash-sel").innerHTML = showSS ? ["tab", "bloc", "coin"].map(v => `<button type="button" data-ss="${v}" class="${ss === v ? "active" : ""}" aria-pressed="${ss === v}">${t("ss_" + v)}</button>`).join("") : "";
    el.querySelector(".dash-sel").style.display = showSS ? "" : "none";
    const body = el.querySelector("#dash-body");
    body.className = "ss-" + ss;
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.machine : null;
    body.innerHTML = shown.length
      ? (lay === "list" ? machineList(s, shown, ctx.admin) : `<div class="cards machines-grid">${shown.map(o => machineCard(s, o.m, o.x, ctx.admin)).join("")}</div>`)
      : `<div class="alert info">${!all.length ? t(ctx.admin ? "no_machine_admin" : "no_machine_op") : t("no_match")}</div>`;
    if (focused) { const f = body.querySelector(`[data-machine="${focused}"]`); if (f) f.focus({ preventScroll: true }); }
  }

  // v5.13 : total de la machine depuis sa mise en service, et part carte / espèces (admin)
  function totalCards(m, today) {
    const tot = m.tot;
    if (!tot) return `<div class="card"><div class="label">${t("tot_title")}</div><div class="value v-small">—</div><div class="petit">${t("tot_wait")}</div></div>`;
    const card = tot.cv != null ? tot.cv : null, cash = card != null ? Math.max(0, Math.round((tot.v - card) * 100) / 100) : null;
    const cashN = tot.cn != null ? Math.max(0, tot.n - tot.cn) : null;
    const rc = today && today.rc ? today.rc : 0, re = Math.max(0, Math.round(((today && today.r) || 0) * 100) / 100 - rc);
    return `<div class="card tot-card"><div class="label">${t("tot_title")}</div><div class="value">${F.eur(tot.v)}</div><div class="petit">${t("tot_sub", { n: F.num(tot.n), d: F.dt(tot.t) })}</div></div>
        <div class="card pay-card"><div class="label">${t("pay_title")}</div>${card == null
          ? `<div class="value v-small">—</div><div class="petit">${t("pay_none")}</div>`
          : `<div class="pay-rows"><div>${t("pay_line", { k: t("pay_card"), v: F.eur(card), n: F.num(tot.cn) })}</div><div>${t("pay_line", { k: t("pay_cash"), v: F.eur(cash), n: F.num(cashN) })}</div></div>
          <div class="petit">${t("pay_today", { c: F.eur(rc), e: F.eur(re) })}</div><div class="petit">${t("pay_calc")}</div>`}</div>`;
  }

  // ---------- Choix de la machine (vues Détails / Produits) ----------
  function machinePicker(s, current, id) {
    return `<label class="picker">${t("machine")} :
      <select id="${id}" data-nav-machine="1">${s.machines.map(m =>
        `<option value="${m.num}" ${m.num === current ? "selected" : ""}>#${m.num} — ${E(m.street)}, ${E(m.city)}</option>`).join("")}</select></label>`;
  }

  // ---------- Tableau des lots (sélection / type / qté / date du lot) ----------
  function lotsTable(s, m, opts) {
    const mission = M.openMission(s, m.num);
    let rows = "";
    m.sels.forEach(sel => {
      M.sortLots(sel);
      const q = M.qty(sel);
      if (!sel.lots.length) {
        rows += `<tr class="sel-first empty"><td class="selno">${sel.n}</td><td>${prod(sel.type)}</td><td>0 <span class="petit">/ ${sel.cap}</span></td><td>—</td><td></td><td><span class="tag c-empty">${t("sel_empty")}</span></td></tr>`;
        return;
      }
      // v5.36.1 : plusieurs lots dans la sélection : sur téléphone (cartes de l'appli opérateur), chaque carte redit « 19 · lot 2/2 » et le pain,
      // et les cartes de la sélection sont collées dans un même cadre bleu (en faisant défiler, on voit qu'on reste dans la même sélection)
      const nb = sel.lots.length;
      sel.lots.forEach((l, j) => {
        const old = M.isOld(s, l);
        const planned = mission && mission.removeBefore && !l.kept && l.date < mission.removeBefore;
        const invalid = l.kept && M.isMandatory(s, l);
        const hot = old || planned || invalid;
        // « ➖ Retirer » sur chaque lot : on choisit combien de pains enlever (admin et opérateur)
        const mvBtn = !invalid && m.sels.some(x => x !== sel && x.type === sel.type)
          ? `<button class="btn petit secondary mv-btn" data-act="move" data-sel="${sel.n}" data-lot="${l.id}" title="${E(t("btn_move_tip"))}"><span class="mv-arrows">⇄</span> ${t("btn_move")}</button>` : "";
        const rmBtn = `<button class="btn petit ${hot ? "" : "secondary"}" data-act="rm-bread" data-sel="${sel.n}" data-lot="${l.id}" title="${E(t("btn_rm_tip"))}">➖ ${t("btn_withdraw")}</button>${mvBtn}`;
        let status;
        // gardé une fois (encore bon) : valable jusqu'au jour suivant, puis invalide (à retirer) ; pas de 2e « Encore bon »
        if (invalid) status = `<span class="tag c-must">⛔ ${t("lot_invalid")}</span>${l.keptAt ? `<div class="petit">${t("kept_on", { d: F.dt(l.keptAt) })}</div>` : ""}${rmBtn}`;
        else if (l.kept) status = `<span class="tag c-kept">⏳ ${t("lot_kept")}</span><div class="petit">${t("kept_until", { d: F.dt(l.keptAt || s.now), u: F.dt(M.invalidAt(s, l)) })}</div>${rmBtn}`;
        else if (old || planned) status = `<span class="tag c-remove">${t("lot_remove")}</span>
          <button class="btn petit secondary" data-act="keep" data-sel="${sel.n}" data-lot="${l.id}" title="${E(t("btn_keep_tip"))}">${t("btn_keep")}</button>${rmBtn}`;
        else status = `<span class="tag c-ok">${t("lot_ok")}</span>${rmBtn}`;
        const lotK = nb > 1 ? `<span class="lot-k"> ${t("lot_k", { i: j + 1, n: nb })}</span>` : "";
        const grp = nb > 1 ? " sel-grp" + (j === nb - 1 ? " sel-end" : "") : "";
        rows += `<tr class="${j === 0 ? "sel-first" : ""}${grp} ${hot ? "lot-old" : ""}">
          <td class="selno"><span class="${j === 0 ? "" : "sel-rep"}">${sel.n}${lotK}</span></td>
          <td>${j === 0 ? prod(sel.type) : `<span class="sel-rep">${prod(sel.type)}</span>`}</td>
          <td>${l.qty}${j === 0 ? ` <span class="petit">(${q}/${sel.cap})</span>` : ""}
            ${l.qty > 1 ? `<button class="btn petit secondary" data-act="split" data-sel="${sel.n}" data-lot="${l.id}" title="${t("split_tip")}">✂ ${t("btn_split")}</button>` : ""}</td>
          <td><input type="datetime-local" class="lot-date" id="lotdate-${m.num}-${l.id}" value="${F.toInput(l.date)}" data-sel="${sel.n}" data-lot="${l.id}">${l.estimated ? ` <span class="petit">${t("estimated")}</span>` : ""}</td>
          <td>${F.age(s.now - l.date)}</td>
          <td class="wrap">${status}</td></tr>`;
      });
    });
    return moveRequests(s, m) + `<div class="table-scroll"><table class="lots">
      <thead><tr><th>${t("col_sel")}</th><th>${t("col_type")}</th><th>${t("col_qty")}</th><th>${t("col_lotdate")}</th><th>${t("col_age")}</th><th>${t("col_status")}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  // Fenêtre « dater autrement quelques pains d'un lot » (date par pain, pas seulement par lot)
  function splitDialog(num, selN, lotId) {
    const s = BA.Store.get(), m = M.machine(s, num), sel = m && M.sel(m, selN);
    const lot = sel && sel.lots.find(l => l.id === Number(lotId));
    if (!lot || lot.qty < 2) return;
    const root = document.getElementById("modal-root");
    const close = () => { root.innerHTML = ""; };
    root.innerHTML = `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><div><h2>✂ ${t("split_title")}</h2>
        <div class="petit">#${m.num} · ${t("col_sel")} ${sel.n} · ${F.dt(lot.date)} · ${t("split_lot_qty", { n: lot.qty })}</div></div></div>
      <p class="note">${t("split_help")}</p>
      <label class="field-row">${t("split_n")} <input type="number" class="num-in big-in" id="sp-n" min="1" max="${lot.qty - 1}" value="1"></label>
      <label class="field-row">${t("split_date")} <input type="datetime-local" id="sp-date" value="${F.toInput(lot.date)}"></label>
      <div id="sp-err"></div>
      <div class="wz-actions"><button class="btn big" id="sp-ok">✔ ${t("btn_split_ok")}</button>
        <button class="btn big secondary" id="sp-cancel">${t("btn_cancel_short")}</button></div>
    </div></div>`;
    document.getElementById("sp-cancel").onclick = close;
    document.getElementById("sp-ok").onclick = () => {
      const n = Number(document.getElementById("sp-n").value), ms = F.fromInput(document.getElementById("sp-date").value);
      if (!(n >= 1 && n <= lot.qty - 1) || !ms) { document.getElementById("sp-err").innerHTML = `<div class="alert err">${t("split_err")}</div>`; return; }
      BA.Actions.splitLot(num, selN, lotId, n, ms);
      close();
    };
  }

  // ---------- Petit message en bas de l'écran (quelques secondes) ----------
  function toast(text, ms) {
    let el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = text; el.classList.add("on");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("on"), ms || 4500);
  }

  // ---------- Fenêtre « Retirer des pains » (au choix, admin et opérateur) ----------
  // lotId : lot sur lequel on a cliqué (prérempli : tout le lot s'il est à retirer, sinon 1 pain) ;
  // sans lotId (depuis Produits / Stock) : 1 pain du lot le plus ancien.
  const REASONS = ["old", "damaged", "stock", "gift", "other"];
  function removeDialog(num, selN, lotId) {
    const s = BA.Store.get(), m = M.machine(s, num), sel = m && M.sel(m, selN);
    if (!sel) return;
    M.sortLots(sel);
    if (!sel.lots.length) { toast(t("rm_none")); return; }
    const mission = M.openMission(s, m.num);
    const isOld = l => M.mustRemove(s, l, mission);
    const target = sel.lots.find(l => l.id === Number(lotId)) || sel.lots[0];
    const pre = l => l !== target ? 0 : (lotId != null && isOld(l) ? l.qty : 1);
    const reason = isOld(target) ? "old" : "damaged";
    const root = document.getElementById("modal-root");
    const back = document.activeElement;
    const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => { document.removeEventListener("keydown", key, true); root.innerHTML = ""; if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true }); };
    root.innerHTML = `<div class="modal-back dlg-back"><div class="modal rm-modal" role="dialog" aria-modal="true" aria-labelledby="rm-title">
      <div class="modal-head"><div><h2 id="rm-title">➖ ${t("rm_title")}</h2>
        <div class="petit">#${m.num} · ${t("col_sel")} ${sel.n} · ${prod(sel.type)} · ${E(m.street)}</div></div></div>
      <p class="note">${t("rm_help")}</p>
      <div class="table-scroll"><table class="compact wz rm-table"><thead><tr><th>${t("rm_col_lot")}</th><th>${t("rm_col_age")}</th><th>${t("rm_col_in")}</th><th>${t("rm_col_out")}</th></tr></thead>
        <tbody>${sel.lots.map(l => `<tr class="${isOld(l) ? "lot-old" : ""}"><td class="nowrap">${F.dt(l.date)}${l.kept
          ? (M.isMandatory(s, l) ? ` <span class="tag c-must">⛔ ${t("lot_invalid_short")}</span>` : ` <span class="tag c-kept">⏳ ${t("lot_kept_short")}</span>`)
          : isOld(l) ? ` <span class="tag c-remove">${t("lot_remove")}</span>` : ""}</td>
          <td>${F.age(s.now - l.date)}</td><td class="big-num">${l.qty}</td>
          <td><input type="number" class="num-in big-in rm-in" data-lot="${l.id}" min="0" max="${l.qty}" value="${pre(l)}"></td></tr>`).join("")}</tbody></table></div>
      <div class="rm-fields">
        <label>${t("rm_reason")} <select id="rm-reason" class="auto-w">${REASONS.map(r => `<option value="${r}" ${r === reason ? "selected" : ""}>${t("rr_" + r)}</option>`).join("")}</select></label>
        <label>${t("rm_note")} <input type="text" id="rm-note" class="txt-in" maxlength="80" placeholder="${E(t("rm_note_ph"))}"></label>
      </div>
      <p class="petit" id="rm-total"></p>
      <div id="rm-err"></div>
      <div class="wz-actions"><button class="btn big" id="rm-ok">✔ ${t("rm_ok")}</button>
        <button class="btn big secondary" id="rm-cancel">${t("btn_cancel_short")}</button></div>
    </div></div>`;
    document.addEventListener("keydown", key, true);
    const ins = () => Array.from(root.querySelectorAll(".rm-in"));
    const total = () => { const n = ins().reduce((a, i) => a + Math.max(0, Math.round(Number(i.value) || 0)), 0); root.querySelector("#rm-total").textContent = t("rm_total", { n }); };
    ins().forEach(i => i.oninput = total); total();
    root.querySelector("#rm-cancel").onclick = close;
    root.querySelector(".dlg-back").onclick = e => { if (e.target.classList.contains("dlg-back")) close(); };
    root.querySelector("#rm-ok").onclick = () => {
      const items = ins().map(i => ({ lotId: i.dataset.lot, qty: i.value === "" ? 0 : Number(i.value), max: Number(i.max) }));
      const bad = items.some(x => !(x.qty >= 0) || x.qty > x.max || Math.round(x.qty) !== x.qty) || !items.some(x => x.qty > 0);
      if (bad) { root.querySelector("#rm-err").innerHTML = `<div class="alert err">${t("rm_err")}</div>`; return; }
      const res = BA.Actions.removeBread(num, sel.n, items, root.querySelector("#rm-reason").value, root.querySelector("#rm-note").value) || {};
      if (res.err) { root.querySelector("#rm-err").innerHTML = `<div class="alert err">${t(res.err)}</div>`; return; }
      close();
      toast("✅ " + t("rm_done", { n: res.removed, s: sel.n }));
      BA.Shell.renderView();
    };
    const first = ins().find(i => Number(i.value) > 0) || ins()[0];
    if (first) { first.focus(); first.select(); }
  }

  // ---------- v5.36.1 : fenêtre « 📅 Changer la date » (Stock en tableau, admin et opérateur) ----------
  // Tous les lots de la sélection, chacun avec sa date de livraison. Seules les dates changées sont enregistrées
  // (BA.Actions.setLotDates : notées dans l'Historique, avec qui les a changées). Pas de date dans le futur.
  function dateDialog(num, selN) {
    const s = BA.Store.get(), m = M.machine(s, num), sel = m && M.sel(m, selN);
    if (!sel) return;
    M.sortLots(sel);
    if (!sel.lots.length) { toast(t("rm_none")); return; }
    const mission = M.openMission(s, m.num);
    const hot = l => (l.kept && M.isMandatory(s, l)) || (!l.kept && M.mustRemove(s, l, mission));
    const tag = l => l.kept ? (M.isMandatory(s, l) ? ` <span class="tag c-must">⛔ ${t("lot_invalid_short")}</span>` : ` <span class="tag c-kept">⏳ ${t("lot_kept_short")}</span>`)
      : M.mustRemove(s, l, mission) ? ` <span class="tag c-remove">${t("lot_remove")}</span>` : "";
    const root = document.getElementById("modal-root");
    const back = document.activeElement;
    const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => { document.removeEventListener("keydown", key, true); root.innerHTML = ""; if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true }); };
    root.innerHTML = `<div class="modal-back dlg-back"><div class="modal dt-modal" role="dialog" aria-modal="true" aria-labelledby="dt-title">
      <div class="modal-head"><div><h2 id="dt-title">📅 ${t("dt_title")}</h2>
        <div class="petit">#${m.num} · ${t("col_sel")} ${sel.n} · ${prod(sel.type)} · ${E(m.street)}</div></div></div>
      <p class="note">${t("dt_help")}</p>
      <div class="dt-list">${sel.lots.map(l => `<div class="dt-row${hot(l) ? " lot-old" : ""}">
        <div class="dt-info"><b>${t("n_breads", { n: l.qty })}</b><span class="petit">${F.age(Math.max(0, s.now - l.date))}</span>${tag(l)}</div>
        <label class="field-row">${t("col_lotdate")} <input type="datetime-local" class="dt-in" data-lot="${l.id}" value="${F.toInput(l.date)}" max="${F.toInput(s.now)}"></label></div>`).join("")}</div>
      <div id="dt-err"></div>
      <div class="wz-actions"><button class="btn big" id="dt-ok">✔ ${t("btn_save")}</button>
        <button class="btn big secondary" id="dt-cancel">${t("btn_cancel_short")}</button></div>
    </div></div>`;
    document.addEventListener("keydown", key, true);
    root.querySelector("#dt-cancel").onclick = close;
    root.querySelector(".dlg-back").onclick = e => { if (e.target.classList.contains("dlg-back")) close(); };
    root.querySelector("#dt-ok").onclick = () => {
      const now = BA.Store.get().now;
      const items = Array.from(root.querySelectorAll(".dt-in")).filter(i => i.value !== i.defaultValue).map(i => ({ lot: i.dataset.lot, ms: F.fromInput(i.value) }));
      const err = items.some(x => !x.ms) ? "dt_err_bad" : items.some(x => x.ms > now + 5 * M.MIN) ? "dt_err_future" : null;
      if (err) { root.querySelector("#dt-err").innerHTML = `<div class="alert err">${t(err)}</div>`; return; }
      BA.Actions.setLotDates(num, sel.n, items);           // v5.36.2 : toutes ensemble (échanger deux dates ne fond plus les lots)
      close();
      if (!items.length) return;
      toast("✅ " + t("dt_done", { n: items.length, s: sel.n }));
      BA.Shell.renderView();
    };
    const first = root.querySelector(".dt-in"); if (first) first.focus();
  }

  // ---------- Déplacer du pain entre deux sélections du même produit ----------
  // Demandes en attente d'une machine encore valables (sélections et lot toujours là)
  function openMoves(s, m) {
    return (s.moves || []).filter(r => {
      if (r.num !== m.num) return false;
      const a = M.sel(m, r.from), b = M.sel(m, r.to);
      if (!a || !b || a.type !== b.type) return false;
      return a.lots.some(l => Math.floor(l.date / M.MIN) === Math.floor(r.date / M.MIN) && l.qty > 0);
    });
  }
  function moveRequests(s, m) {
    const list = openMoves(s, m);
    if (!list.length) return "";
    return `<div class="alert info mv-req"><b>⇄ ${t("mv_todo_title")}</b>${list.map(r => `
      <div class="mv-req-row"><span>${t("mv_todo", { q: r.qty, d: F.dt(r.date), a: r.from, b: r.to, type: prod(r.type) })}</span>
        <span class="mv-req-btns"><button class="btn petit" data-act="mv-done" data-req="${r.id}">✔ ${t("mv_done")}</button>
        <button class="btn petit secondary" data-act="mv-cancel" data-req="${r.id}">✖ ${t("mv_cancel")}</button></span></div>`).join("")}</div>`;
  }
  function moveDialog(num, selN, lotId) {
    const s = BA.Store.get(), m = M.machine(s, num), from = m && M.sel(m, selN);
    if (!from) return;
    M.sortLots(from);
    const movable = () => from.lots.filter(l => !(l.kept && M.isMandatory(s, l)));      // un pain invalide ne se déplace pas
    let lot = movable().find(l => l.id === Number(lotId)) || movable()[0];           // sans lot choisi : le plus ancien
    const targets = m.sels.filter(x => x !== from && x.type === from.type);
    if (!targets.length) { toast(t("mv_err_type")); return; }
    if (!lot) { toast(t("mv_err_invalid")); return; }
    const admin = M.who() === "admin";
    const free = x => Math.max(0, x.cap - M.qty(x));
    const root = document.getElementById("modal-root");
    const back = document.activeElement;
    const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => { document.removeEventListener("keydown", key, true); root.innerHTML = ""; if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true }); };
    const best = targets.slice().sort((a, b) => free(b) - free(a))[0];
    root.innerHTML = `<div class="modal-back dlg-back"><div class="modal mv-modal" role="dialog" aria-modal="true" aria-labelledby="mv-title">
      <div class="modal-head"><div><h2 id="mv-title"><span class="mv-arrows">⇄</span> ${t("mv_title")}</h2>
        <div class="petit">#${m.num} · ${prod(from.type)} · ${E(m.street)}</div></div></div>
      <p class="mv-from" id="mv-from"></p>
      <div class="rm-fields">
        ${movable().length > 1 ? `<label>${t("mv_lot")} <select id="mv-lot" class="auto-w">${movable().map(l => `<option value="${l.id}" ${l === lot ? "selected" : ""}>${F.dt(l.date)} — ${t("n_breads", { n: l.qty })}${l.kept ? " ⏳" : ""}</option>`).join("")}</select></label>` : ""}
        <label>${t("mv_to")} <select id="mv-to" class="auto-w">${targets.map(x => `<option value="${x.n}" ${x === best ? "selected" : ""}>${t("col_sel")} ${x.n} — ${M.qty(x)}/${x.cap}</option>`).join("")}</select></label>
        <label>${t("mv_qty")} <input type="number" id="mv-qty" class="num-in big-in" min="1" step="1"></label>
      </div>
      <div id="mv-preview"></div>
      <p class="note">${t("mv_fifo")}</p>
      <div id="mv-err"></div>
      <div class="wz-actions">
        <button class="btn big" id="mv-ok">✔ ${admin ? t("mv_now") : t("mv_ok_op")}</button>
        ${admin ? `<button class="btn big secondary" id="mv-ask">📨 ${t("mv_ask")}</button>` : ""}
        <button class="btn big secondary" id="mv-cancel">${t("btn_cancel_short")}</button></div>
    </div></div>`;
    document.addEventListener("keydown", key, true);
    const toSel = () => M.sel(m, root.querySelector("#mv-to").value);
    const qtyIn = root.querySelector("#mv-qty");
    const refresh = (reset) => {
      const to = toSel(), room = Math.min(lot.qty, free(to));
      qtyIn.max = Math.max(1, room);
      root.querySelector("#mv-from").innerHTML = t("mv_from", { s: from.n, q: lot.qty, d: F.dt(lot.date), age: F.age(s.now - lot.date) }) + (lot.kept ? ` <span class="tag c-kept">⏳ ${t("lot_kept_short")}</span>` : "");
      if (reset || !qtyIn.value) qtyIn.value = 1;                      // un seul pain par défaut (on peut en mettre 2, 3…)
      if (Number(qtyIn.value) > Math.max(1, room)) qtyIn.value = Math.max(1, room);
      const q = Math.max(0, Math.round(Number(qtyIn.value) || 0));
      // ordre de sortie dans la sélection d'arrivée après le déplacement (le plus ancien d'abord)
      const after = to.lots.map(l => ({ d: l.date, q: l.qty, mine: false })).concat(q > 0 ? [{ d: lot.date, q, mine: true }] : []).sort((a, b) => a.d - b.d);
      root.querySelector("#mv-preview").innerHTML = `<div class="mv-prev"><b>${t("mv_after", { s: to.n })}</b><ol>${after.map((x, i) => `<li class="${x.mine ? "mine" : ""}">${t("n_breads", { n: x.q })} · ${F.dt(x.d)}${i === 0 ? ` <span class="tag c-ok">${t("mv_first")}</span>` : ""}${x.mine ? ` ← ${t("mv_moved")}` : ""}</li>`).join("")}</ol>
        <div class="petit">${t("mv_left", { s: from.n, q: lot.qty - q })}</div></div>`;
      root.querySelector("#mv-ok").disabled = room < 1; if (root.querySelector("#mv-ask")) root.querySelector("#mv-ask").disabled = room < 1;
      root.querySelector("#mv-err").innerHTML = room < 1 ? `<div class="alert err">${t("mv_err_space")}</div>` : "";
    };
    root.querySelector("#mv-to").onchange = () => refresh(true);
    const lotSel = root.querySelector("#mv-lot");
    if (lotSel) lotSel.onchange = () => { lot = movable().find(l => l.id === Number(lotSel.value)) || lot; refresh(true); };
    qtyIn.oninput = () => refresh(false);
    refresh(true);
    const go = fn => {
      const to = Number(root.querySelector("#mv-to").value);
      const res = fn(to, Math.round(Number(qtyIn.value))) || {};
      if (res.err) { root.querySelector("#mv-err").innerHTML = `<div class="alert err">${t(res.err)}</div>`; return; }
      close();
      return Object.assign({ to }, res);
    };
    root.querySelector("#mv-cancel").onclick = close;
    root.querySelector(".dlg-back").onclick = e => { if (e.target.classList.contains("dlg-back")) close(); };
    root.querySelector("#mv-ok").onclick = () => {
      const res = go((to, q) => BA.Actions.moveLot(num, from.n, to, lot.id, q));
      if (res) { toast("✅ " + t("mv_done_msg", { q: res.qty, a: from.n, b: res.to })); BA.Shell.renderView(); }
    };
    if (root.querySelector("#mv-ask")) root.querySelector("#mv-ask").onclick = () => {
      const res = go((to, q) => BA.Actions.requestMove(num, from.n, to, lot.id, q));
      if (res) { toast("📨 " + t("mv_asked")); BA.Shell.renderView(); }
    };
    qtyIn.focus(); qtyIn.select();
  }

  function bindMoves(el) {
    el.querySelectorAll("[data-act=mv-done]").forEach(b => b.onclick = () => {
      const res = BA.Actions.doMove(b.dataset.req) || {};
      toast(res.err ? "⚠️ " + t(res.err) : "✅ " + t("mv_done_ok", { q: res.qty }));
      BA.Shell.renderView();
    });
    el.querySelectorAll("[data-act=mv-cancel]").forEach(b => b.onclick = () => { BA.Actions.cancelMove(b.dataset.req); BA.Shell.renderView(); });
  }

  function bindLotActions(el, num) {
    el.querySelectorAll("[data-act=move]").forEach(b => b.onclick = () => moveDialog(num, b.dataset.sel, b.dataset.lot));
    bindMoves(el);
    el.querySelectorAll("[data-act=keep]").forEach(b => b.onclick = () => BA.Actions.keepLot(num, b.dataset.sel, b.dataset.lot));
    el.querySelectorAll("[data-act=rm-bread]").forEach(b => b.onclick = () => removeDialog(num, b.dataset.sel, b.dataset.lot));
    el.querySelectorAll("[data-act=split]").forEach(b => b.onclick = () => splitDialog(num, b.dataset.sel, b.dataset.lot));
    el.querySelectorAll("input.lot-date").forEach(inp => dateInput(inp, v => {
      const ms = F.fromInput(v);
      if (ms) BA.Actions.setLotDate(num, inp.dataset.sel, inp.dataset.lot, ms);
    }));
  }

  // ---------- Historique des interventions ----------
  function interventionsTable(s, num) {
    const list = s.interventions.filter(x => x.num === num).slice(0, 10);
    if (!list.length) return `<p class="note">${t("no_interventions")}</p>`;
    return `<div class="table-scroll"><table>
      <thead><tr><th>${t("col_when")}</th><th>${t("col_inv_gap")}</th><th>${t("col_removed")}</th><th>${t("col_loaded")}</th><th>${t("col_delivery")}</th><th>${t("col_status")}</th></tr></thead>
      <tbody>${list.map(it => {
        const gap = it.inv.reduce((a, r) => a + (r.real - r.exp), 0);
        const rem = it.rem.reduce((a, r) => a + r.removed, 0);
        const load = it.load.reduce((a, r) => a + r.qty, 0);
        return `<tr><td>${F.dt(it.start)}</td><td>${it.inv.length ? (gap > 0 ? "+" : "") + gap : "—"}</td><td>${rem}</td><td>${load}</td>
          <td>${it.delivery ? F.dt(it.delivery) : "—"}</td><td>${t("it_" + it.status)}${it.auto ? ` <span class="petit">(${t("it_auto")})</span>` : ""}</td></tr>`;
      }).join("")}</tbody></table></div>`;
  }

  // ---------- Détails machine : alertes (v5.11) ----------
  // Actives : une par une. Résolues : une ligne par alerte identique (« Porte ouverte ×7, la dernière le … »),
  // à déplier. L'admin peut archiver (une, un groupe, ou toutes les résolues d'un coup) : elles restent dans
  // Alertes → « Archivées ».
  const groupKey = e => e.code + "|" + (e.key || "");
  function detailAlerts(s, m, evs, ctx) {
    if (!evs.length) {
      const arch = s.events.filter(e => e.num === m.num && e.archived && !e.deleted).length;
      return `<p class="note">${t("no_alerts")}${ctx.admin && arch ? ` <button class="link-btn" data-det-archived="1">${t("det_al_see_archived", { n: arch })}</button>` : ""}</p>`;
    }
    const act = evs.filter(e => !e.resolved), done = evs.filter(e => e.resolved);
    const groups = [];
    done.forEach(e => { const k = groupKey(e); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, list: [] }); g.list.push(e); });
    groups.forEach(g => g.list.sort((a, b) => b.t - a.t));
    groups.sort((a, b) => b.list[0].t - a.list[0].t);
    const arch = s.events.filter(e => e.num === m.num && e.archived && !e.deleted).length;
    const tools = ctx.admin && (done.length || arch) ? `<div class="al-tools">
        ${done.length ? `<button class="btn secondary petit" id="det-arch-done">📦 ${t("det_al_arch_done", { n: done.length })}</button>` : ""}
        ${arch ? `<button class="link-btn" data-det-archived="1">${t("det_al_see_archived", { n: arch })}</button>` : ""}</div>` : "";
    const actHtml = act.length ? act.map(e => eventHtml(s, e, ctx.admin)).join("") : `<p class="note">✅ ${t("det_al_none_active")}</p>`;
    const grpHtml = groups.map(g => {
      const e = g.list[0], n = g.list.length;
      return `<div class="al-group"><span class="al-count" title="${E(t("det_al_times", { n }))}">×${n}</span>
        <span class="al-t"><b>${evTitle(s, e)}</b> <span class="petit">— ${t(n > 1 ? "det_al_resolved_n" : "det_al_resolved_1", { d: F.dt(e.resolvedAt || e.t) })}</span></span>
        ${ctx.admin ? `<button class="btn secondary petit" data-arch-group="${E(g.k)}">📦 ${t("btn_archive")}</button>` : ""}
        <details class="al-more"><summary>${t("det_al_show", { n })}</summary>${g.list.map(x => eventHtml(s, x, ctx.admin)).join("")}</details></div>`;
    }).join("");
    return `${tools}${actHtml}${groups.length ? `<h4>${t("det_al_resolved_title", { n: done.length })}</h4>${grpHtml}` : ""}`;
  }
  function bindDetailAlerts(el, ctx, evs, redraw) {
    el.querySelectorAll("[data-det-archived]").forEach(b => b.onclick = () => { BA.Shell.state.alertFilter = "archived"; BA.Shell.state.alertCat = "all"; BA.Shell.go("alerts"); });
    if (!ctx.admin) return;
    const done = msg => { redraw(); toast(msg); };
    const all = el.querySelector("#det-arch-done");
    if (all) all.onclick = () => { const n = BA.Actions.archiveEvents(evs.filter(e => e.resolved).map(e => e.id)); done(t("archive_done_n", { n })); };
    el.querySelectorAll("[data-arch-group]").forEach(b => b.onclick = () => {
      const n = BA.Actions.archiveEvents(evs.filter(e => e.resolved && groupKey(e) === b.dataset.archGroup).map(e => e.id));
      done(t("archive_done_n", { n }));
    });
    el.querySelectorAll("[data-resolve]").forEach(b => b.onclick = () => { BA.Actions.resolveEvent(b.dataset.resolve); done(t("resolve_done")); });
    el.querySelectorAll("[data-archive]").forEach(b => b.onclick = () => {
      const e = evs.find(x => x.id === Number(b.dataset.archive));
      const go = () => { BA.Actions.archiveEvent(b.dataset.archive, true); done(t("archive_done")); };
      if (e && !e.resolved) confirmDialog({ title: t("archive_confirm_t", { n: 1 }), html: `<p>${t("archive_confirm_all", { n: 1 })}</p>`, ok: "📦 " + t("btn_archive"), onOk: go });
      else go();
    });
  }

  // ---------- Détails machine ----------
  function renderDetails(el, ctx) {
    const s = BA.Store.get();
    // v5 : flotte vide, ou machine supprimée sur un autre appareil
    const m = M.machine(s, BA.Shell.state.machine) || s.machines[0];
    if (!m) { el.innerHTML = `<h2>📊 ${t("nav_details")}</h2><div class="alert info">${t(ctx.admin ? "no_machine_admin" : "no_machine_op")}</div>`; return; }
    BA.Shell.state.machine = m.num;
    const x = M.stats(s, m);
    const today = (s.daily[M.dayKey(s.now)] || {})[m.num] || { s: 0, r: 0, l: 0, x: 0 };
    const lastIt = s.interventions.find(i => i.num === m.num && i.status === "done");
    const evs = s.events.filter(e => e.num === m.num && !e.archived && (ctx.admin || M.OPERATOR_CATS.includes(e.cat)));
    const mission = M.openMission(s, m.num);
    const tempBad = tempBadOf(s, m);
    const openIt = s.interventions.find(x => x.num === m.num && x.status === "open");     // v5.25 : « Remplir » pas terminé

    el.innerHTML = `
      <h2>📊 ${t("nav_details")}</h2>
      ${machinePicker(s, m.num, "det-machine")}
      ${ctx.admin && BA.Boitiers && BA.Boitiers.detail ? BA.Boitiers.detail(m) : ""}
      ${m.door ? `<div class="alert door">🚪 <b>${t("door_banner")}</b>${m.doorAt ? " (" + t("door_since", { d: F.age(Math.max(0, s.now - m.doorAt)) }) + ")" : ""} — ${t("door_explain")}</div>` : ""}
      ${openIt ? `<div class="alert warn it-open">🧺 ${t("it_open_banner", { d: F.dt(openIt.start), h: F.age(Math.max(0, s.now - openIt.start)) })}
        ${BA.Wizard ? `<button type="button" class="btn petit" id="it-resume">🧺 ${t("it_open_resume")}</button>` : ""}
        <button type="button" class="btn petit secondary" id="it-close" data-it="${openIt.id}">✖ ${t("it_open_close")}</button></div>` : ""}
      ${mission ? `<div class="alert info">🧾 ${t("mission_banner", { n: mission.load })}${mission.removeBefore ? " " + t("mission_remove_before", { d: F.dt(mission.removeBefore) }) : ""}${mission.mandatory ? " " + t("mission_must", { n: mission.mandatory }) : ""}</div>` : ""}
      <div class="cards">
        <div class="card"><div class="label">${t("lbl_status")}</div><div class="value v-small">${pill(x.st)}</div><div class="petit">${E(m.street)}, ${E(m.city)} · S/N ${E(m.serial)}</div></div>
        <div class="card"><div class="label">${t("lbl_fill")}</div><div class="value">${x.total}/${x.cap}</div><div class="gauge st-${x.st}"><span style="width:${x.pct}%"></span></div></div>
        <div class="card"><div class="label">${t("lbl_temp")}</div><div class="value ${tempBad ? "c-error-t" : ""}">${tempTxt(m)}</div><div class="petit">${t("temp_range", { a: s.settings.tempMin, b: s.settings.tempMax })}</div></div>
        <div class="card"><div class="label">${t("lbl_last_sale")}</div><div class="value v-small">${m.lastSale ? F.date(m.lastSale) + " " + F.clock(m.lastSale) : "—"}</div><div class="petit">${m.door || m.power ? t("sales_blocked") : seenTxt(s, m)}</div></div>
        ${ctx.admin ? `<div class="card"><div class="label">${t("lbl_sales_today")}</div><div class="value">${today.s}</div><div class="petit">${F.eur(today.r)}</div></div>` : ""}
        ${ctx.admin ? totalCards(m, today) : ""}
        <div class="card"><div class="label">${t("lbl_last_intervention")}</div><div class="value v-small">${lastIt ? F.dt(lastIt.end) : "—"}</div></div>
      </div>
      ${BA.MachineView ? BA.MachineView.modeSwitch() : ""}
      ${BA.MachineView && BA.MachineView.on() ? moveRequests(s, m) + BA.MachineView.block(s, m) : ""}
      ${BA.MachineView ? BA.MachineView.fold("lots", "🍞 " + t("lots_title"), `<p class="note">${t("lots_note", { h: s.settings.thrHours })}</p>`, lotsTable(s, m, ctx))
        : `<h3>🍞 ${t("lots_title")}</h3><p class="note">${t("lots_note", { h: s.settings.thrHours })}</p>${lotsTable(s, m, ctx)}`}
      <h3>🧾 ${t("det_last_moves")}</h3>
      ${BA.History.recent(s, m.num, ctx.admin, 8)}
      <h3>⚠️ ${t("machine_alerts")}</h3>
      ${detailAlerts(s, m, evs, ctx)}
      <h3>🧺 ${t("interventions_title")}</h3>
      ${interventionsTable(s, m.num)}`;

    el.querySelector("#det-machine").onchange = e => { BA.Shell.state.machine = Number(e.target.value); renderDetails(el, ctx); };
    const itR = el.querySelector("#it-resume"); if (itR) itR.onclick = () => BA.Wizard.open(m.num);
    const itC = el.querySelector("#it-close");
    if (itC) itC.onclick = () => confirmDialog({
      title: "✖ " + t("it_open_close_title", { n: m.num }),
      html: `<p>${t("it_open_close_text")}</p>`,
      ok: "✖ " + t("it_open_close"),
      onOk: () => { BA.Actions.cancelIntervention(Number(itC.dataset.it)); renderDetails(el, ctx); }
    });
    bindDetailAlerts(el, ctx, evs, () => renderDetails(el, ctx));
    bindLotActions(el, m.num);
    if (BA.MachineView && BA.MachineView.on()) BA.MachineView.bind(el, m);
    BA.History.bindRecent(el, m.num);
  }

  // ---------- Produits / Stock : sélections modifiables (admin et opérateur) ----------
  // Les modifications s'enregistrent dès qu'on quitte la case.
  // On peut ajouter une sélection, choisir un type ou en écrire un nouveau,
  // et supprimer une sélection (même avec du stock : confirmation demandée).
  function typeOptions(s, current, withNew) {
    return M.types(s).map(ty => `<option value="${E(ty)}" ${ty === current ? "selected" : ""}>${prod(ty)}</option>`).join("")
      + (withNew ? `<option value="__new">➕ ${t("new_type")}</option>` : "");
  }

  function stockTable(s, m, admin) {
    const mission = M.openMission(s, m.num);
    const st = BA.Shell.state;
    const ed = st.selEdit && st.selEdit.num === m.num ? st.selEdit : null;
    const f = st.selForm && st.selForm.num === m.num ? st.selForm : (st.selForm = { num: m.num, n: "", type: m.sels[0] ? m.sels[0].type : "blanc", newType: "", cap: 6, price: "" });
    if (f.type !== "__new" && !M.types(s).includes(f.type)) f.type = M.types(s)[0];   // type qui n'est plus proposé
    const msg = st.selMsg && st.selMsg.num === m.num ? st.selMsg : null;
    // v5.36.1 : la date du plus vieux pain est un bouton : il ouvre « 📅 Changer la date » (tous les lots de la sélection)
    const dtBtn = (sel, o) => `<button type="button" class="btn petit secondary dt-btn" data-act="lot-dates" data-sel="${sel.n}" title="${E(t("dt_btn_tip"))}" aria-label="${E(t("dt_btn_tip"))} ${sel.n}">📅 ${F.dt(o.date)}</button>`;
    const rows = m.sels.map(sel => {
      const q = M.qty(sel);
      const o = M.oldestLot(sel);
      const sum = f => sel.lots.filter(f).reduce((a, l) => a + l.qty, 0);
      const inv = sum(l => l.kept && M.isMandatory(s, l));            // gardés une fois, devenus invalides : à retirer obligatoirement
      const kept = sum(l => l.kept && !M.isMandatory(s, l));          // gardés une fois : valables jusqu'au jour suivant
      const rem = sum(l => !l.kept && M.mustRemove(s, l, mission));   // trop vieux (ou demandés par l'admin)
      const tags = (rem ? `<span class="tag c-remove">${t("n_to_remove", { n: rem })}</span>` : "")
        + (inv ? `<span class="tag c-must" title="${E(t("kept_invalid_tip"))}">${t("n_invalid", { n: inv })}</span>` : "")
        + (kept ? `<span class="tag c-kept" title="${E(t("kept_next"))}">${t("chip_kept", { n: kept })}</span>` : "");
      const status = q === 0 ? `<span class="tag c-empty">${t("sel_empty")}</span>` : tags || `<span class="tag c-ok">${t("lot_ok")}</span>`;
      const typeCell = ed && ed.sel === sel.n
        ? `<span class="new-type"><input id="ps-newtype-${m.num}-${sel.n}" class="ps-newtype" data-sel="${sel.n}" type="text" maxlength="40" placeholder="${E(t("new_type_ph"))}" value="${E(ed.value || "")}">
            <button class="btn petit" data-act="type-ok" data-sel="${sel.n}">✔</button><button class="btn petit secondary" data-act="type-cancel">✖</button></span>`
        : `<select id="ps-type-${m.num}-${sel.n}" data-sel="${sel.n}" class="ps-type">${typeOptions(s, sel.type, true)}</select>`;
      return `<tr class="${q === 0 ? "empty" : ""}">
        <td><input id="ps-n-${m.num}-${sel.n}" class="ps-n num-in sel-in" type="number" min="1" max="999" value="${sel.n}" data-sel="${sel.n}" aria-label="${E(t("col_sel"))}"></td>
        <td>${typeCell}</td>
        <td><input id="ps-cap-${m.num}-${sel.n}" class="ps-cap num-in" type="number" min="1" max="50" value="${sel.cap}" data-sel="${sel.n}"></td>
        <td class="nowrap"><b>${q}</b>${q > 0 ? ` <button class="btn petit secondary rm-mini" data-act="rm-bread" data-sel="${sel.n}" title="${E(t("btn_rm_tip"))}" aria-label="${E(t("btn_rm_tip"))} ${sel.n}">➖</button>` : ""}${o ? `<div class="petit only-phone">${dtBtn(sel, o)}</div>` : ""}</td>
        <td class="no-phone">${o ? `<span class="dt-cell">${dtBtn(sel, o)}<span class="petit">(${t("n_breads", { n: o.qty })} · ${F.age(s.now - o.date)})</span></span>` : "—"}</td>
        <td><input id="ps-price-${m.num}-${sel.n}" class="ps-price num-in" type="number" min="0" step="0.1" value="${sel.price.toFixed(2)}" data-sel="${sel.n}" aria-label="${E(t("col_price"))} ${sel.n}"></td>
        <td>${status}</td>
        <td class="nowrap">${q > 0 && m.sels.some(x => x !== sel && x.type === sel.type) ? `<button class="btn petit secondary mv-btn" data-act="sel-move" data-sel="${sel.n}" title="${E(t("btn_move_tip"))}" aria-label="${E(t("btn_move"))} ${sel.n}"><span class="mv-arrows">⇄</span>${admin ? "" : " " + t("btn_move")}</button> ` : ""}${m.sels.length > 1 ? `<button class="btn petit secondary sel-del" data-act="sel-del" data-sel="${sel.n}" title="${E(t("btn_del_sel"))}" aria-label="${E(t("btn_del_sel"))} ${sel.n}">🗑${admin ? "" : " " + t("btn_del_short")}</button>` : ""}</td></tr>`;
    }).join("");
    return `
      ${msg ? `<div class="alert ${msg.kind === "ok" ? "info" : "err"}">${msg.kind === "ok" ? "✅" : "⚠️"} ${E(msg.text)}</div>` : ""}
      <div class="table-scroll"><table class="sel-table">
      <thead><tr><th>${t("col_sel")}</th><th>${t("col_type")}</th><th>${t("col_cap")}</th><th>${t("col_qty")}</th><th class="no-phone">${t("col_oldest")}</th><th>${t("col_price")}</th><th>${t("col_status")}</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      <div class="card add-sel">
        <h3>➕ ${t("add_sel_title")}</h3>
        <div class="add-sel-row">
          <label>${t("col_sel")} <input id="as-n-${m.num}" class="num-in" type="number" min="1" max="999" value="${E(f.n)}" data-f="n"></label>
          <label>${t("col_type")} <select id="as-type-${m.num}" class="auto-w" data-f="type">${typeOptions(s, f.type, true).replace(`value="__new"`, `value="__new" ${f.type === "__new" ? "selected" : ""}`)}</select></label>
          ${f.type === "__new" ? `<label>${t("new_type_name")} <input id="as-newtype-${m.num}" type="text" maxlength="40" class="txt-in" placeholder="${E(t("new_type_ph"))}" value="${E(f.newType)}" data-f="newType"></label>` : ""}
          <label>${t("col_cap")} <input id="as-cap-${m.num}" class="num-in" type="number" min="1" max="50" value="${E(f.cap)}" data-f="cap"></label>
          <label>${t("col_price")} <input id="as-price-${m.num}" class="num-in" type="number" min="0" step="0.1" placeholder="${s.settings.salePrice.toFixed(2)}" value="${E(f.price)}" data-f="price"></label>
          <button class="btn" data-act="sel-add">➕ ${t("btn_add_sel")}</button>
        </div>
        <p class="petit">${t("add_sel_help")}</p>
      </div>`;
  }

  function bindStockTable(el, num, admin, rerender) {
    const st = BA.Shell.state;
    const say = (err, okKey, vars) => {
      st.selMsg = err ? { num, kind: "err", text: t(err) } : okKey ? { num, kind: "ok", text: t(okKey, vars) } : null;
      clearTimeout(st.selMsgTimer);
      st.selMsgTimer = setTimeout(() => { st.selMsg = null; }, 6000);
      afterClick(rerender);
    };
    el.querySelectorAll(".ps-n").forEach(i => i.onchange = () => {
      const v = Number(i.value);
      if (v === Number(i.dataset.sel)) return;
      say(BA.Actions.updateSelection(num, i.dataset.sel, { n: v }), "saved_sel");
    });
    el.querySelectorAll(".ps-type").forEach(i => i.onchange = () => {
      if (i.value === "__new") { st.selEdit = { num, sel: Number(i.dataset.sel), value: "" }; rerender(); const n = el.querySelector(".ps-newtype"); if (n) n.focus(); return; }
      say(BA.Actions.updateSelection(num, i.dataset.sel, { type: i.value }), "saved_sel");
    });
    el.querySelectorAll(".ps-newtype").forEach(i => {
      i.oninput = () => { if (st.selEdit) st.selEdit.value = i.value; };
      i.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); el.querySelector('[data-act="type-ok"]').click(); } };
    });
    el.querySelectorAll('[data-act="type-ok"]').forEach(b => b.onclick = () => {
      const v = (st.selEdit && st.selEdit.value || "").trim();
      if (!v) { say("err_type"); return; }
      st.selEdit = null;
      say(BA.Actions.updateSelection(num, b.dataset.sel, { newType: v }), "saved_sel");
    });
    el.querySelectorAll('[data-act="type-cancel"]').forEach(b => b.onclick = () => { st.selEdit = null; rerender(); });
    el.querySelectorAll(".ps-cap").forEach(i => i.onchange = () => say(BA.Actions.updateSelection(num, i.dataset.sel, { cap: Number(i.value) }), "saved_sel"));
    el.querySelectorAll(".ps-price").forEach(i => i.onchange = () => { const v = Number(i.value); if (i.value !== "" && v >= 0) say(BA.Actions.updateSelection(num, i.dataset.sel, { price: v }), "saved_price", { n: i.dataset.sel, p: F.eur(v) }); else say("err_price"); });
    el.querySelectorAll('.sel-table [data-act="rm-bread"]').forEach(b => b.onclick = () => removeDialog(num, b.dataset.sel));
    el.querySelectorAll('.sel-table [data-act="lot-dates"]').forEach(b => b.onclick = () => dateDialog(num, b.dataset.sel));
    el.querySelectorAll('.sel-table [data-act="sel-move"]').forEach(b => b.onclick = () => moveDialog(num, b.dataset.sel, null));
    // Suppression : une fenêtre demande toujours de confirmer (avec un avertissement s'il reste du pain dedans)
    el.querySelectorAll('[data-act="sel-del"]').forEach(b => b.onclick = () => {
      const m = M.machine(BA.Store.get(), num), cur = b.closest("tr") && b.closest("tr").querySelector(".ps-n");
      // (numéro de sélection changé juste avant le clic : on prend le nouveau numéro de la ligne)
      const sel = m && (M.sel(m, b.dataset.sel) || (cur ? M.sel(m, cur.value) : null));
      if (!sel) { say("err_sel_missing"); return; }
      const n = sel.n, q = M.qty(sel), type = prod(sel.type);
      confirmDialog({
        title: "🗑 " + t("del_sel_title", { n }),
        html: q > 0
          ? `<div class="alert warn">⚠️ <b>${t("del_sel_warn", { n, q, type })}</b></div><p class="note">${t("del_sel_warn_note", { q })}</p>`
          : `<p>${t("del_sel_empty", { n, type })}</p><p class="note">${t("del_undo")}</p>`,
        ok: "🗑 " + t("del_sel_ok"), danger: true,
        onOk: () => {
          const m2 = M.machine(BA.Store.get(), num), s2 = m2 && M.sel(m2, n), left = s2 ? M.qty(s2) : 0;
          const err = BA.Actions.removeSelection(num, n);
          say(err, left > 0 ? "deleted_sel_q" : "deleted_sel", { n, q: left });
        }
      });
    });
    // formulaire d'ajout : valeurs gardées pendant la saisie
    const f = st.selForm;
    el.querySelectorAll(".add-sel [data-f]").forEach(i => {
      i.oninput = () => { f[i.dataset.f] = i.value; };
      if (i.dataset.f === "type") i.onchange = () => { f.type = i.value; rerender(); if (f.type === "__new") { const n = el.querySelector(`#as-newtype-${num}`); if (n) n.focus(); } };
    });
    const add = el.querySelector('[data-act="sel-add"]');
    if (add) add.onclick = () => {
      el.querySelectorAll(".add-sel [data-f]").forEach(i => { f[i.dataset.f] = i.value; });
      const err = BA.Actions.addSelection(num, { n: f.n, type: f.type, newType: f.newType, cap: f.cap, price: f.price });
      if (!err) {
        const added = M.sel(M.machine(BA.Store.get(), num), Number(f.n));
        if (f.type === "__new" && added) f.type = added.type;     // le nouveau type reste choisi pour la suivante
        f.n = ""; f.newType = ""; f.price = "";
      }
      say(err, "added_sel");
    };
  }

  // ---------- Alertes ----------
  function evVars(s, e) {
    const d = Object.assign({ sel: "", type: "" }, e.data);
    // v5 : champs des alertes des vraies machines (texte venant de la machine : protégé)
    const raw = {};
    ["title", "expl", "code", "sous", "sol", "when", "off", "on", "total", "a", "b", "msg"].forEach(k => { if (d[k] != null) raw[k] = E(d[k]); });
    if (raw.expl) raw.expl = raw.expl.charAt(0).toUpperCase() + raw.expl.slice(1);
    Object.assign(raw, {
      when2: d.when ? t("ev_when", { d: E(d.when) }) : "", sous2: d.sous ? "/" + E(d.sous) : "",
      sol2: d.sol ? t("ev_sol", { s: E(d.sol) }) : "", st2: d.active === true ? t("ev_still") : d.active === false ? t("ev_over") : "",
      cnt2: Number(d.count) > 1 ? " — ×" + Number(d.count) : ""
    });
    const vars = {
      ...raw,
      sel: d.sel, type: d.type ? prod(d.type) : "", temp: d.temp != null ? F.num(d.temp, 1) : "",
      // v5.34.5 : « Plus de pain gris » (nom du pain dans la phrase) et les sélections concernées
      typel: d.type ? F.esc(prodLow(d.type)) : "", sels: Array.isArray(d.sels) ? d.sels.map(Number).join(", ") : "", sn: Array.isArray(d.sels) ? d.sels.length : 0,
      from: d.from != null ? F.eur(d.from) : "", to: d.to != null ? F.eur(d.to) : "",
      lot: d.lotDate ? F.dt(d.lotDate) : "", qty: d.qty || "", lost: d.lost || 0, gained: d.gained || 0, h: s.settings.thrHours,
      kept: d.keptAt ? F.dt(d.keptAt) : "",
      // v5.38 : relevés douteux, conflits de Remplir
      n: d.n != null ? Number(d.n) : "", heures: d.h != null && isFinite(Number(d.h)) ? F.num(Number(d.h), 1) : "?",
      cap: d.cap != null ? Number(d.cap) : "", max: d.max != null ? Number(d.max) : "",
      bas2: e.code === "COUNTERS_DOWN" ? (d.ignore ? t("ev_down_ignore", { n: Number(d.n) || 1 }) : t("ev_down_new")) : ""
    };
    // v5.39 : coupures de courant. POWER_LOG : journal de la machine (heure de la machine, ou aucune si son horloge est arrêtée ;
    // court : moins d'une minute, horloge en marche, v5.40.0) ;
    // POWER_CUT : heures du boîtier (dernier signe de vie, retour du courant) et durée au plus
    if (e.code === "POWER_LOG") vars.txt = d.court ? t("evd_power_log_m", { off: E(d.off || "?") }) : d.off && d.off === d.on ? t("evd_power_log_x", { off: E(d.off) }) : t("evd_power_log_n", { off: E(d.off || "?"), on: E(d.on || "?") });
    if (e.code === "POWER_CUT") vars.txt = cutTxt(d);
    return vars;
  }
  function cutTxt(d) {
    const ret = Number(d.ret) || 0, dep = Number(d.dep) || 0;
    if (!dep) return t("ev_cut_nodep", { ret: F.dt(ret) });
    // mêmes heures et même durée que la notification (F.cutWin)
    return t(d.boite === false ? "ev_cut_mach" : d.precis === false ? "ev_cut_rel" : d.conf === true ? "ev_cut_both" : cutLong(d) ? "ev_cut_long" : "ev_cut_prob", F.cutWin(dep, ret));
  }
  // v5.39.4 : une ancienne alerte « coupure » où la machine n'a rien noté est un redémarrage du boîtier, pas une coupure de courant
  const cutLong = d => Number(d.dep) > 0 && Number(d.ret) - Number(d.dep) >= 20000;      // courant absent 20 s au moins (le boîtier seul redémarre en 3 à 6 s)
  const boxOnly = e => e.code === "POWER_CUT" && e.data && e.data.conf !== true && e.data.boite !== false && e.data.precis !== false && !cutLong(e.data);
  const evTitle = (s, e) => t(boxOnly(e) ? "ev_POWER_BOX" : "ev_" + e.code, evVars(s, e));
  function eventHtml(s, e, withActions, withTrash) {
    const cls = e.resolved ? "info fini" : e.level === "err" ? "err" : e.level === "warn" ? "warn" : "info";
    const vars = evVars(s, e);
    const state = e.resolved ? `<span class="tag c-ok">${t("ev_resolved")} ${e.resolvedAt ? F.dt(e.resolvedAt) : ""}</span>` : `<span class="tag c-active">${t("ev_active")}</span>`;
    // v5.30 : dans la corbeille : Restaurer / Effacer pour de bon ; ailleurs (page Alertes) : Archiver ou Désarchiver, et Supprimer
    const left = e.deleted ? Math.max(0, Math.ceil((e.deleted + BA.Actions.TRASH_DAYS * 86400000 - s.now) / 86400000)) : 0;
    const actions = !withActions ? ""
      : e.deleted ? `<button class="btn petit secondary" data-restore="${e.id}">↩️ ${t("btn_restore")}</button><button class="btn petit secondary" data-purge="${e.id}">❌ ${t("btn_purge")}</button>`
      : (!e.resolved ? `<button class="btn petit secondary" data-resolve="${e.id}">✔ ${t("btn_resolve")}</button>` : "")
        + (e.archived ? `<button class="btn petit secondary" data-unarchive="${e.id}">${t("btn_unarchive")}</button>` : `<button class="btn petit secondary" data-archive="${e.id}">📦 ${t("btn_archive")}</button>`)
        + (withTrash ? `<button class="btn petit secondary" data-delete="${e.id}">🗑 ${t("btn_delete")}</button>` : "");
    return `<div class="alert ${cls}">
      <div class="ev-head"><b>${(boxOnly(e) ? t("ev_POWER_BOX", vars) : t("ev_" + e.code, vars))}</b><span class="petit">#${e.num} · ${F.dt(e.t)}</span></div>
      <div class="sous">${t("evd_" + e.code, vars)}</div>
      <div class="ev-foot">${state}<span class="tag">${t("cat_" + e.cat)}</span>${e.deleted ? `<span class="tag">🗑 ${t("ev_trash_left", { n: left })}</span>` : e.archived ? `<span class="tag">${t("ev_archived")}</span>` : ""}${actions}</div>
    </div>`;
  }

  function renderAlerts(el, ctx) {
    const s = BA.Store.get();
    const st = BA.Shell.state;
    st.alertFilter = st.alertFilter || "active";
    st.alertCat = st.alertCat || "all";
    const cats = ctx.admin ? [...M.OPERATOR_CATS, "business"] : M.OPERATOR_CATS;
    let list = s.events.filter(e => cats.includes(e.cat));
    if (!ctx.admin) list = list.filter(e => !e.archived);
    // v5.30 : filtre par machine (les numéros de machines supprimées y sont aussi, pour retrouver leurs anciennes alertes)
    const nums = [...new Set([...s.machines.map(m => m.num), ...list.map(e => e.num)])].sort((x, y) => x - y);
    if (st.alertMachine !== undefined && st.alertMachine !== "all" && !nums.includes(Number(st.alertMachine))) st.alertMachine = "all";
    st.alertMachine = st.alertMachine === undefined ? "all" : st.alertMachine;
    if (st.alertMachine !== "all") list = list.filter(e => e.num === Number(st.alertMachine));
    const counts = {
      active: list.filter(e => !e.resolved && !e.archived).length,
      resolved: list.filter(e => e.resolved && !e.archived).length,
      archived: list.filter(e => e.archived && !e.deleted).length,
      all: list.filter(e => !e.deleted).length,
      trash: list.filter(e => e.deleted).length
    };
    const f = ctx.admin || ["active", "resolved", "all"].includes(st.alertFilter) ? st.alertFilter : "active";   // l'opérateur n'a ni « Archivées » ni « Corbeille »
    list = list.filter(e => f === "all" ? !e.deleted : f === "active" ? !e.resolved && !e.archived : f === "resolved" ? e.resolved && !e.archived : f === "trash" ? !!e.deleted : e.archived && !e.deleted);
    if (st.alertCat !== "all") list = list.filter(e => e.cat === st.alertCat);
    const filters = ctx.admin ? ["active", "resolved", "archived", "all", "trash"] : ["active", "resolved", "all"];
    // archivage / suppression en lot : exactement les alertes affichées dans cet onglet (sans celles déjà archivées ; la suppression garde aussi les archivées)
    const bulk = ctx.admin && f !== "archived" && f !== "trash" ? list.filter(e => !e.archived) : [];
    const bulkDel = ctx.admin && f !== "trash" ? list.filter(e => !e.deleted) : [];
    const mSel = `<select id="alert-machine" class="auto-w" aria-label="${E(t("alert_machine"))}"><option value="all">${t("alert_machine_all")}</option>${nums.map(n => `<option value="${n}" ${String(st.alertMachine) === String(n) ? "selected" : ""}>${M.numTxt ? M.numTxt(n) : "#" + n}</option>`).join("")}</select>`;
    el.innerHTML = `
      <h2>⚠️ ${t("nav_alerts")}</h2>
      ${ctx.admin ? "" : `<p class="note">${t("alerts_op_note")}</p>`}
      <div class="toolbar">
        <div class="seg">${filters.map(k => `<button data-filter="${k}" class="${f === k ? "active" : ""}">${k === "trash" ? "🗑 " : ""}${t("af_" + k)} (${counts[k]})</button>`).join("")}</div>
        ${mSel}
        <select id="alert-cat" class="auto-w"><option value="all">${t("cat_all")}</option>${cats.map(c => `<option value="${c}" ${st.alertCat === c ? "selected" : ""}>${t("cat_" + c)}</option>`).join("")}</select>
        ${bulk.length ? `<button class="btn secondary" id="archive-shown">📦 ${t("btn_archive_shown", { n: bulk.length })}</button>` : ""}
        ${bulkDel.length ? `<button class="btn secondary" id="delete-shown">🗑 ${t("btn_delete_shown", { n: bulkDel.length })}</button>` : ""}
        ${f === "trash" && list.length ? `<button class="btn secondary" id="empty-trash">❌ ${t("btn_empty_trash", { n: list.length })}</button>` : ""}
      </div>
      ${ctx.admin ? `<p class="note">${t(f === "trash" ? "trash_note" : "archive_note", { d: BA.Actions.TRASH_DAYS })}</p>` : ""}
      ${list.length ? list.slice(0, 120).map(e => eventHtml(s, e, ctx.admin, ctx.admin)).join("") : `<div class="alert info">${t(f === "trash" ? "trash_empty" : "no_alerts")}</div>`}`;
    el.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => { st.alertFilter = b.dataset.filter; renderAlerts(el, ctx); });
    el.querySelector("#alert-cat").onchange = e => { st.alertCat = e.target.value; renderAlerts(el, ctx); };
    el.querySelector("#alert-machine").onchange = e => { st.alertMachine = e.target.value; renderAlerts(el, ctx); };
    if (ctx.admin) {
      // après chaque action, l'écran est redessiné tout de suite (sans attendre la mise à jour suivante)
      const done = msg => { renderAlerts(el, ctx); toast(msg); };
      const ab = el.querySelector("#archive-shown");
      if (ab) ab.onclick = () => {
        const ids = bulk.map(e => e.id), act = bulk.filter(e => !e.resolved).length;
        const go = () => { const n = BA.Actions.archiveEvents(ids); done(t("archive_done_n", { n })); };
        if (!act) { go(); return; }
        const why = act === ids.length ? t("archive_confirm_all", { n: act }) : t("archive_confirm", { a: act });
        confirmDialog({ title: t("archive_confirm_t", { n: ids.length }), html: `<p>${why}</p>`, ok: "📦 " + t("btn_archive"), onOk: go });
      };
      el.querySelectorAll("[data-resolve]").forEach(b => b.onclick = () => { BA.Actions.resolveEvent(b.dataset.resolve); done(t("resolve_done")); });
      el.querySelectorAll("[data-archive]").forEach(b => b.onclick = () => { BA.Actions.archiveEvent(b.dataset.archive, true); done(t("archive_done")); });
      el.querySelectorAll("[data-unarchive]").forEach(b => b.onclick = () => { BA.Actions.archiveEvent(b.dataset.unarchive, false); done(t("unarchive_done")); });
      // v5.30 : corbeille. Supprimer demande toujours confirmation (une alerte encore active le dit en plus) ; restaurer ne demande rien
      const delAsk = (ids, nAct) => confirmDialog({ title: t("delete_confirm_t", { n: ids.length }),
        html: `<p>${t("delete_confirm", { n: ids.length, d: BA.Actions.TRASH_DAYS })}</p>${nAct ? `<p>${t("delete_confirm_act", { a: nAct })}</p>` : ""}`,
        ok: "🗑 " + t("btn_delete"), onOk: () => { const n = BA.Actions.deleteEvents(ids); done(t("delete_done_n", { n, d: BA.Actions.TRASH_DAYS })); } });
      const dsh = el.querySelector("#delete-shown");
      if (dsh) dsh.onclick = () => delAsk(bulkDel.map(e => e.id), bulkDel.filter(e => !e.resolved).length);
      el.querySelectorAll("[data-delete]").forEach(b => b.onclick = () => {
        const e = s.events.find(x => x.id === Number(b.dataset.delete));
        delAsk([Number(b.dataset.delete)], e && !e.resolved ? 1 : 0);
      });
      el.querySelectorAll("[data-restore]").forEach(b => b.onclick = () => { BA.Actions.restoreEvents([b.dataset.restore]); done(t("restore_done")); });
      const purgeAsk = ids => confirmDialog({ title: t("purge_confirm_t", { n: ids.length }), html: `<p>${t("purge_confirm", { n: ids.length })}</p>`,
        ok: "❌ " + t("btn_purge"), danger: true, onOk: () => { const n = BA.Actions.purgeEvents(ids); done(t("purge_done_n", { n })); } });
      el.querySelectorAll("[data-purge]").forEach(b => b.onclick = () => purgeAsk([Number(b.dataset.purge)]));
      const et = el.querySelector("#empty-trash");
      if (et) et.onclick = () => purgeAsk(list.map(e => e.id));
    }
  }

  // ---------- Connexion RS232 (version test : lecture seule) ----------
  function renderRs232(el, ctx) {
    const s = BA.Store.get();
    el.innerHTML = `
      <h2>🔌 ${t("nav_rs232")}</h2>
      <div class="alert info">${ctx.admin ? t("rs_admin_note") : t("rs_op_note")}</div>
      <div class="table-scroll"><table>
        <thead><tr><th>${t("machine")}</th><th>${t("col_address")}</th><th>${t("col_link")}</th><th>${t("col_last_data")}</th></tr></thead>
        <tbody>${s.machines.map(m => `<tr><td class="selno">#${m.num}</td><td>${E(m.street)}, ${E(m.city)}</td>
          <td>${m.online ? `<span class="tag c-ok">🟢 ${t("online")}</span>` : `<span class="tag">${t("offline")}</span>`}</td>
          <td>${F.clock(m.lastSeen || s.now)}</td></tr>`).join("")}</tbody></table></div>`;
  }


  // ---------------- Fenêtre de détail (v4.8.9) ----------------
  // S'ouvre par-dessus la page, visible tout de suite (PC et téléphone). Fermer : ✖ (data-det-close), Échap, clic à côté.
  // bind(root, close) peut rendre une fonction de nettoyage (par exemple détruire un graphique).
  function openWindow(html, cls, bind) {
    const root = document.getElementById("modal-root"), back = document.activeElement;
    let cleanup = null;
    const key = e => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const close = () => {
      document.removeEventListener("keydown", key, true);
      if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
      root.innerHTML = "";
      if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
    };
    root.innerHTML = `<div class="modal-back det-back"><div class="modal det-modal ${cls || ""}" role="dialog" aria-modal="true" aria-labelledby="det-title">${html}</div></div>`;
    document.addEventListener("keydown", key, true);
    root.querySelector(".det-back").onclick = e => { if (e.target.classList.contains("det-back")) close(); };
    root.querySelectorAll("[data-det-close]").forEach(b => { b.onclick = close; });
    const f = root.querySelector("[data-det-close]"); if (f) f.focus({ preventScroll: true });
    if (bind) cleanup = bind(root, close) || null;
    return close;
  }

  // ================= GRAPHIQUES (v4.8.8) =================
  // Couleurs lues dans les variables CSS --chart-* (un seul endroit à changer, par exemple pour un thème clair).
  // Palette vérifiée sur le fond des graphiques (#1e293b) : contraste ≥ 3:1, distinguable par les daltoniens.
  function chartTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (n, fb) => (css.getPropertyValue(n) || "").trim() || fb;
    const rgb = hex => { const h = String(hex).replace("#", ""); const n = parseInt(h.length === 3 ? h.replace(/./g, c => c + c) : h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    return {
      surface: v("--chart-surface", "#1e293b"), tip: v("--chart-tip", "#0f172a"), ink: v("--chart-ink", "#e2e8f0"), muted: v("--chart-muted", "#94a3b8"),
      grid: v("--chart-grid", "#2b3a52"), axis: v("--chart-axis", "#475569"), context: v("--chart-context", "#64748b"),
      good: v("--chart-good", "#0ca30c"), bad: v("--chart-bad", "#d03b3b"),
      loaded: v("--chart-loaded", "#3987e5"), sold: v("--chart-sold", "#199e70"), returned: v("--chart-returned", "#d95926"), rev: v("--chart-rev", "#9085e9"),
      font: getComputedStyle(document.body).fontFamily || "system-ui, sans-serif",
      wash(hex, a) { const [r, g, b] = rgb(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; },
      lighten(hex, f) { const [r, g, b] = rgb(hex).map(x => Math.round(x + (255 - x) * f)); return `rgb(${r}, ${g}, ${b})`; }
    };
  }
  // Trait vertical qui suit la souris : on vise une date, pas une ligne de 2 px
  const chartCrosshair = {
    id: "baCross",
    afterDatasetsDraw(ch, args, opts) {
      const act = ch.tooltip && ch.tooltip.getActiveElements ? ch.tooltip.getActiveElements() : [];
      if (!act.length) return;
      const x = Math.round(act[0].element.x) + 0.5, a = ch.chartArea, g = ch.ctx;
      g.save(); g.strokeStyle = opts.color || "#94a3b8"; g.globalAlpha = 0.45; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, a.top); g.lineTo(x, a.bottom); g.stroke(); g.restore();
    }
  };
  // Une seule valeur écrite sur le graphique : la dernière (au bout de la courbe, ou au-dessus de la dernière barre)
  const chartEndLabel = {
    id: "baEnd",
    afterDatasetsDraw(ch, args, opts) {
      if (!opts || !opts.text) return;
      const meta = ch.getDatasetMeta(0), i = meta.data.length - 1, el = i >= 0 ? meta.data[i] : null;
      if (!el) return;
      const v = ch.data.datasets[0].data[i], g = ch.ctx;
      g.save(); g.font = `600 12px ${opts.font || "system-ui, sans-serif"}`; g.fillStyle = opts.color || "#e2e8f0";
      if (opts.bar) { g.textAlign = "center"; g.textBaseline = v < 0 ? "top" : "bottom"; g.fillText(opts.text, el.x, el.y + (v < 0 ? 6 : -6)); }
      else { g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(opts.text, el.x + 9, el.y); }
      g.restore();
    }
  };
  // Couleur qui change exactement à zéro : « bon » au-dessus, « mauvais » en dessous (bénéfice / perte)
  function chartSignColor(good, bad) {
    return c => {
      const ch = c.chart, a = ch.chartArea;
      if (!a || !ch.scales.y) return good;
      const y0 = ch.scales.y.getPixelForValue(0), r = Math.min(1, Math.max(0, (y0 - a.top) / Math.max(1, a.bottom - a.top)));
      const gr = ch.ctx.createLinearGradient(0, a.top, 0, a.bottom);
      gr.addColorStop(0, good); gr.addColorStop(r, good); gr.addColorStop(r, bad); gr.addColorStop(1, bad);
      return gr;
    };
  }

  // v5.34 : sous un « label.field-row », l'explication (p.petit) est repliée derrière un petit bouton « i » (Paramètres)
  let helpSeq = 0;
  function helpToggles(root) {
    if (!root) return;
    root.querySelectorAll("label.field-row + p.petit").forEach(p => {
      const lab = p.previousElementSibling;
      if (!lab || lab.parentElement.classList.contains("help-row")) return;
      const row = document.createElement("div"); row.className = "help-row";
      lab.parentNode.insertBefore(row, lab); row.appendChild(lab);
      const b = document.createElement("button"), id = "help-" + (++helpSeq);
      b.type = "button"; b.className = "help-btn"; b.title = t("help_show");
      b.setAttribute("aria-label", t("help_show") + " : " + (lab.firstChild && lab.firstChild.nodeType === 3 ? lab.firstChild.nodeValue.trim() : ""));
      b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", id);
      b.innerHTML = BA.Icons ? BA.Icons.get("info") : "i";
      p.id = id; p.classList.add("help-txt"); p.hidden = true;
      b.onclick = () => { const show = p.hidden; p.hidden = !show; b.setAttribute("aria-expanded", String(show)); };
      row.appendChild(b);
    });
  }

  BA.UI = {
    F, E, t, prod, pill, ICON, NAV_ICONS, helpToggles,
    renderDashboard, renderDetails, renderAlerts, renderRs232,
    machinePicker, lotsTable, openMoves, moveRequests, bindMoves, bindLotActions, stockTable, bindStockTable, eventHtml, evTitle, interventionsTable, prodText, prodLow, typesOutChip,
    confirmDialog, dateInput, afterClick, removeDialog, moveDialog, dateDialog, toast, openWindow,
    chartTheme, chartCrosshair, chartEndLabel, chartSignColor
  };

  // ================= COQUILLE DE L'APPLI =================
  // Les vues « en direct » sont redessinées à chaque changement (1 fois par seconde avec le simulateur).
  // Pour ne jamais gêner l'utilisateur :
  // - on attend s'il est en train d'écrire dans une case ou si une liste déroulante / un calendrier est ouvert ;
  // - on attend la fin d'un clic (sinon le bouton serait remplacé entre l'appui et le relâchement) ;
  // - après le dessin, la case active garde le curseur et les tableaux gardent leur défilement horizontal.
  const PICKER = "select, input[type=date], input[type=datetime-local], input[type=time]";
  const Shell = {
    state: { view: null, machine: null },
    ctx: null,
    ui: { pickEl: null, pickAt: 0, typedAt: 0, focusAt: 0, down: false, downAt: 0, upAt: 0, restoring: false },

    init(ctx) {
      this.ctx = ctx;
      BA.I18n.load(ctx.role);
      this.state.machine = (BA.Store.get().machines[0] || {}).num || null;
      const hash = (location.hash || "").replace("#", "");
      this.state.view = ctx.views.some(v => v.id === hash) ? hash : ctx.views[0].id;
      this.build();
      BA.Store.subscribe(() => this.refresh());
      // suivi des clics, de la saisie et des listes ouvertes (voir editing())
      const u = this.ui;
      document.addEventListener("pointerdown", e => {
        u.down = true; u.downAt = Date.now();
        const p = e.target && e.target.closest && e.target.closest(PICKER);
        if (p) { u.pickEl = p; u.pickAt = Date.now(); }
      }, true);
      const up = () => { u.down = false; u.upAt = Date.now(); };
      document.addEventListener("pointerup", up, true);
      document.addEventListener("pointercancel", up, true);
      document.addEventListener("keydown", e => {
        const el = e.target;
        if (!el || !el.matches) return;
        if (el.matches(PICKER)) { u.pickEl = el; u.pickAt = Date.now(); }
        if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) u.typedAt = Date.now();
      }, true);
      document.addEventListener("change", e => { if (e.target === u.pickEl) u.pickEl = null; }, true);
      document.addEventListener("focusin", () => { if (!u.restoring) u.focusAt = Date.now(); }, true);
      document.addEventListener("focusout", e => { if (e.target === u.pickEl) u.pickEl = null; }, true);
      // clic sur une carte machine → détails
      document.addEventListener("click", e => {
        if (e.target.closest("[data-mv-open]")) return;             // petit bouton ⛶ : plein écran, pas « Détails »
        const card = e.target.closest("[data-machine]");
        if (card && $("#app-main").contains(card)) { this.state.machine = Number(card.dataset.machine); this.go("details"); }
      });
      document.addEventListener("keydown", e => {
        if ((e.key === "Enter" || e.key === " ") && e.target.dataset && e.target.dataset.machine) {
          e.preventDefault(); this.state.machine = Number(e.target.dataset.machine); this.go("details");
        }
      });
      BA.Live.start();      // v5 : heure réelle et entretien des alertes (plus de simulateur)
    },

    build() {
      const c = this.ctx, admin = c.role === "admin";
      document.documentElement.lang = BA.I18n.lang;
      document.title = "Broodautomate — " + t(admin ? "role_admin" : "role_op");
      // v5.11 : design de la version test 4.8.6 — barre latérale (logo, menu, bas : appli, langue, thème, déconnexion),
      // bandeau du haut (titre de la page sur téléphone, état), onglets en bas sur téléphone
      const navViews = admin ? c.views : c.views.filter(v => !v.hidden);
      const cur = this.navId(this.state.view);
      const btn = (v, on) => `<button type="button" data-view="${v.id}" class="${on ? "active" : ""}" ${on ? 'aria-current="page"' : ""}>${this.icon(v.id, v.icon)}<span>${t(v.label)}</span></button>`;
      $("#app-brand").innerHTML = `<button class="brand-mark" id="side-pin" type="button" title="${E(t("nav_pin_tip"))}" aria-label="${E(t("nav_pin_tip"))}">${BRAND}</button>
        <span class="brand-text"><span class="brand-name">Brood<b>automate</b></span><span class="brand-tags"><span class="role-tag">${t(admin ? "role_admin" : "role_op")}</span></span></span>`;
      $("#app-header").innerHTML = `
        <button id="menu-btn" class="icon-btn" type="button" aria-label="${E(t("nav_open"))}" aria-controls="app-side" aria-expanded="false">${this.icon("menu")}</button>
        <h1 id="page-title"></h1>
        <div id="status-bar">
          <span id="sync-status" class="badge"></span>
          ${admin ? `<span id="serial-status" class="badge off" style="display:none">RS232 : ${t("rs_disconnected")}</span>` : ""}
          <span id="online-status" class="badge on"></span>
          <span id="notif-slot"></span>
        </div>`;
      const nav = $("#app-nav");
      nav.className = "";
      nav.setAttribute("aria-label", t("nav_menu"));
      nav.innerHTML = navViews.map(v => btn(v, v.id === cur)).join("");
      const link = !admin && BA.IN_APP ? "" : `<a class="side-link" href="${admin ? "operateur.html" : "index.html"}">${this.icon(admin ? "missions" : "dashboard")}<span>${t(admin ? "open_operator" : "open_admin")}</span></a>`;
      const out = BA.DB && BA.DB.isReady() ? `<button type="button" id="btn-logout" class="side-link side-out" title="${E(BA.DB.email || "")}">${this.icon("logout")}<span>${t("logout")}</span></button>` : "";
      $("#app-side-foot").innerHTML = `${link}
        <div class="side-row">
          <select id="lang-select" aria-label="Langue / Taal / Language">
            ${["fr", "nl", "en"].map(l => `<option value="${l}" ${BA.I18n.lang === l ? "selected" : ""}>${l.toUpperCase()}</option>`).join("")}
          </select>
          <button id="theme-toggle" class="icon-btn" type="button"></button>
        </div>${out}`;
      // téléphone : onglets du bas (admin : 4 pages + « Menu » ; opérateur : ses 4 onglets, « Plus » compris)
      const tabs = admin ? ["dashboard", "details", "products", "alerts"].map(id => c.views.find(v => v.id === id)).filter(Boolean) : navViews;
      const tb = $("#app-tabbar");
      tb.classList.toggle("tab4", !admin && tabs.length === 4);   // v5.25 : 5 onglets chez l'opérateur depuis que le Dashboard y est
      tb.innerHTML = tabs.map(v => btn(v, v.id === cur)).join("")
        + (admin ? `<button id="tab-more" type="button" aria-controls="app-side">${this.icon("menu")}<span>${t("nav_menu")}</span></button>` : "");
      [nav, tb].forEach(n => n.querySelectorAll("button[data-view]").forEach(b => b.onclick = () => this.go(b.dataset.view)));
      this.sideInit();
      $("#app-main").innerHTML = c.views.map(v => `<section id="view-${v.id}" class="view ${v.id === this.state.view ? "active" : ""}"></section>`).join("");
      // les pages qui se redessinent elles-mêmes (onglets de Commander, choix de la machine…) gardent l'icône du titre
      if (!this._titleObs && window.MutationObserver) {
        let raf = 0;
        this._titleObs = new MutationObserver(() => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const v = this.state.view; decorateTitle(document.getElementById("view-" + v), v); }); });
        this._titleObs.observe($("#app-main"), { childList: true, subtree: true });
      }
      $("#app-footer").innerHTML = c.footer();
      if (c.bindFooter) c.bindFooter();
      BA.Theme.bind($("#theme-toggle"));
      $("#lang-select").onchange = e => { BA.I18n.set(e.target.value, c.role); this.build(); };
      if (admin && BA.Rs232 && BA.Rs232.badge) BA.Rs232.badge();
      // v5.38 : la déconnexion efface aussi la copie gardée sur l'appareil. Des changements pas encore envoyés seraient perdus :
      // on prévient d'abord (et on propose d'attendre le réseau)
      const lo = $("#btn-logout");
      if (lo) lo.onclick = () => {
        const partir = async () => {
          try { if (BA.Notifs) await BA.Notifs.retirer(); } catch (e) { /* on continue */ }
          try { if (BA.Store.effacerCopie) await BA.Store.effacerCopie(); } catch (e) { /* on continue */ }
          try { await BA.DB.signOut(); } catch (e) { /* on recharge quand même */ }
          location.reload();
        };
        const attente = BA.Store.pendingCount ? BA.Store.pendingCount() : 0;
        if (!attente) { partir(); return; }
        confirmDialog({ title: t("logout_pending_t"), html: `<p>${t("logout_pending", { n: attente })}</p>`, ok: t("logout_anyway"), danger: true, onOk: partir });
      };
      if (BA.Notifs) BA.Notifs.mount();
      this.title();
      this.renderView();
      this.refreshChrome();
    },

    // Icônes au même trait partout (menu, onglets, titres des pages) ; repli sur l'emoji si l'id est inconnu
    // v5.34 : les autres icônes (à la place des emojis) viennent de js/icons.js
    icon(id, fallback) { return NAV_ICONS[id] || (BA.Icons && BA.Icons.get(id)) || fallback || ""; },

    // ---------- Barre latérale (v5.11, comme la version test 4.8.6) ----------
    // PC : réduite aux icônes, elle s'ouvre quand la souris passe dessus (ou au clavier) ; le logo l'épingle ouverte.
    // Téléphone : le bouton ☰ (ou l'onglet « Menu ») l'ouvre en tiroir ; un toucher à côté ou Échap la ferme.
    sideInit() {
      const side = open => {
        document.body.classList.toggle("side-open", open);
        const mb = $("#menu-btn");
        if (mb) { mb.setAttribute("aria-expanded", open ? "true" : "false"); mb.setAttribute("aria-label", t(open ? "nav_close" : "nav_open")); }
      };
      this.closeSide = () => side(false);
      const phone = () => !!(window.matchMedia && matchMedia("(max-width: 899px)").matches);
      $("#side-pin").onclick = () => {
        if (phone()) { side(false); return; }
        const on = document.documentElement.classList.toggle("side-pinned");
        try { localStorage.setItem("ba_rail_pinned", on ? "1" : "0"); } catch (e) { /* mémoire du navigateur bloquée : tant pis */ }
      };
      $("#menu-btn").onclick = () => side(!document.body.classList.contains("side-open"));
      const more = $("#tab-more"); if (more) more.onclick = () => side(true);
      $("#side-scrim").onclick = () => side(false);
      if (!this._escBound) { this._escBound = true; document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("side-open")) this.closeSide(); }); }
    },
    title() {
      const v = this.ctx.views.find(x => x.id === this.state.view), h = $("#page-title");
      if (v && h) h.textContent = t(v.label);
    },

    // v5.10 : onglet du menu à allumer (une page cachée allume son onglet « parent »)
    navId(view) {
      const v = this.ctx.views.find(x => x.id === view);
      return v && v.hidden && v.parent ? v.parent : view;
    },
    go(view) {
      this.state.view = view;
      try { history.replaceState(null, "", "#" + view); } catch (e) { /* rien */ }
      const navOn = this.navId(view);
      ["#app-nav", "#app-tabbar"].forEach(sel => { const n = $(sel); if (n) n.querySelectorAll("button[data-view]").forEach(b => {
        const on = b.dataset.view === navOn;
        b.classList.toggle("active", on);
        if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
      }); });
      this.title();
      if (this.closeSide) this.closeSide();
      $("#app-main").querySelectorAll(".view").forEach(sec => sec.classList.toggle("active", sec.id === "view-" + view));
      this.renderView(true);
      window.scrollTo(0, 0);
    },

    renderView(fresh) {
      const v = this.ctx.views.find(x => x.id === this.state.view);
      const el = document.getElementById("view-" + v.id);
      if (fresh) { el.innerHTML = ""; v.render(el, this.ctx); decorateTitle(el, v.id); return; }
      // garder la case active (curseur) et le défilement horizontal des tableaux
      const ae = document.activeElement, keep = { scroll: Array.from(el.querySelectorAll(".table-scroll")).map(x => x.scrollLeft) };
      if (ae && ae.id && el.contains(ae)) { keep.id = ae.id; try { keep.a = ae.selectionStart; keep.b = ae.selectionEnd; } catch (e) { /* pas de curseur */ } }
      v.render(el, this.ctx);
      decorateTitle(el, v.id);
      el.querySelectorAll(".table-scroll").forEach((x, i) => { if (keep.scroll[i]) x.scrollLeft = keep.scroll[i]; });
      if (keep.id) {
        const n = document.getElementById(keep.id);
        if (n && n !== document.activeElement && el.contains(n)) {
          this.ui.restoring = true;
          try { n.focus({ preventScroll: true }); } finally { this.ui.restoring = false; }
          if (keep.a != null) try { n.setSelectionRange(keep.a, keep.b); } catch (e) { /* case sans curseur */ }
        }
      }
    },

    // Vrai pendant un clic (et juste après : sur téléphone, le « clic » arrive un peu après le doigt levé)
    clicking() {
      const u = this.ui, now = Date.now();
      return (u.down && now - u.downAt < 10000) || now - u.upAt < 350;
    },
    // Un changement arrivé pendant un clic (souvent l'action de ce clic) : on redessine juste après le clic,
    // sans attendre la mise à jour suivante du simulateur (sinon l'écran restait en retard d'une seconde ou plus)
    soon() {
      if (this.soonT) return;
      this.soonT = setTimeout(() => { this.soonT = null; this.refresh(); }, 400);
    },

    // Vrai si redessiner maintenant gênerait l'utilisateur
    editing() {
      const ae = document.activeElement, u = this.ui, now = Date.now();
      if (this.clicking()) return true;   // clic en cours
      if (!ae || ae === document.body || !$("#app-main").contains(ae) || ae.dataset.live) return false;
      if (u.pickEl === ae && now - u.pickAt < 15000) return true;           // liste / calendrier peut-être ouvert
      if (ae.tagName === "SELECT") return false;
      if (!/^(INPUT|TEXTAREA)$/.test(ae.tagName) || /^(checkbox|radio|button|submit)$/.test(ae.type)) return false;
      return ae.value !== ae.defaultValue || now - u.typedAt < 1500 || now - u.focusAt < 1500;   // saisie en cours
    },

    refreshChrome() {
      const s = BA.Store.get();
      // v5 : état de la synchronisation des données (Supabase) au lieu du simulateur
      const sy = $("#sync-status"), q = BA.Store.status();
      if (sy) {
        const k = q.mode === "local" ? "sync_local" : q.sync === "ok" ? "sync_ok" : q.sync === "sending" ? "sync_sending" : "sync_offline";
        sy.className = "badge " + (k === "sync_ok" || k === "sync_local" ? "on" : k === "sync_sending" ? "warn" : "err");
        sy.textContent = t(k);
        sy.title = (q.error || t("sync_tip")) + (q.lost ? " " + t("sync_lost") : "");
      }
      const os = $("#online-status");
      if (os) {
        const n = s.machines.filter(m => m.online).length, tot = s.machines.length;
        os.textContent = t("online") + " : " + n + "/" + tot; os.title = t("online_tip");
        os.className = "badge " + (!tot ? "off" : n === tot ? "on" : n ? "warn" : "err");     // v5.11 : vert seulement si toutes sont lues
      }
      if (this.ctx.refreshFooter) this.ctx.refreshFooter(s);
    },

    refresh() {
      this.refreshChrome();
      const v = this.ctx.views.find(x => x.id === this.state.view);
      const live = typeof v.live === "function" ? v.live() : v.live;
      if (!live || this.editing() || document.querySelector(".modal-back")) {
        if (live && this.clicking() && !document.querySelector(".modal-back")) this.soon();
        // vue qui ne se redessine pas en direct : petite mise à jour possible (ex. « 3 nouveaux » dans l'Historique)
        if (v.tick) { try { v.tick(document.getElementById("view-" + v.id), this.ctx); } catch (e) { console.error(e); } }
        if (this.ctx.onTick) this.ctx.onTick();
        return;
      }
      this.renderView();
      if (this.ctx.onTick) this.ctx.onTick();
    }
  };
  BA.Shell = Shell;
})();
