import { PGlite } from "@electric-sql/pglite";
// Essai de supabase/v539.sql dans PostgreSQL en mémoire (PGlite), avec les règles d'accès de la vraie base (4g-boitiers.sql).
// (1) table ba_coupures : lecture pour les comptes connectés (admin ET opérateur : l'appli en fait des alertes), aucune écriture
//     par un compte (seule la fonction « ingest », rôle service, écrit), rien pour un visiteur ;
// (2) reprise des coupures déjà reçues, sur une suite de relevés copiée du vrai boîtier de la machine #4 (05/12 → 10/12/2026,
//     contenu raccourci) : exactement les 6 coupures, avec le message d'avant et le relevé qui la montre ; relevés renvoyés à
//     l'identique, journal effacé, envois de la machine (porte) et autres machines sans effet ; relancé = pas de doublon.
// (3) rien d'existant n'est modifié (relevés, boîtiers).
// node tests/sql/v539.test.mjs
import fs from "node:fs"; import path from "node:path";
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const db = new PGlite();
const q = async (s, p) => { try { return await db.query(s, p); } catch (e) { throw new Error(e.message + "\n  SQL: " + s.slice(0, 200)); } };
const essai = async (s, p) => { try { const r = await db.query(s, p); return { ok: true, n: /^\s*select/i.test(s) ? r.rows.length : (r.affectedRows != null ? r.affectedRows : r.rows.length), rows: r.rows }; } catch (e) { return { ok: false, err: e.message }; } };
let ko = 0;
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };
for (const s of ["create role anon", "create role authenticated", "create role service_role bypassrls", "create schema auth",   // comme Supabase : le rôle service passe les règles
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$",
  "create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$",
  "grant usage on schema auth to authenticated, anon", "grant execute on all functions in schema auth to authenticated, anon"]) await q(s);
const lire = f => fs.readFileSync(RACINE + "/supabase/" + f, "utf8");
const lignes = f => lire(f).split("\n").map(l => l.trim()).filter(l => /^(create table|create policy|alter table .* enable row level security)/i.test(l));
for (const c of ["4g-boitiers.sql"].flatMap(lignes)) await q(c);
await q("grant usage on schema public to anon, authenticated, service_role");
await q("grant select, insert, update, delete on all tables in schema public to anon, authenticated");

// ---------- Relevés (contenu raccourci, heures du vrai boîtier, UTC) ----------
const D4 = "00000000-0000-0000-0000-000000000004", D7 = "00000000-0000-0000-0000-000000000007";
await q(`insert into public.devices (id, name, machine_id, key_hash, last_seen, info) values ('${D4}', 'Melrose', 'FAS-BXZRNPD', 'h4', '2026-12-10 11:46:32+00', '{}'), ('${D7}', 'Autre', 'FAS-7', 'h7', '2026-12-10 10:00:00+00', '{}')`);
const POW = n => Array.from({ length: n }, () => "MA5*POW OFF*261204*1311\r\nMA5*POW ON*261204*1311\r\n").join("");
const VA = "DXS*FAS000000001*VA*V1/6*1\r\nVA1*4928320*16609*4928320*16609*0**0\r\n";
const ALLEGE = n => VA + POW(n) + "MA5*TEMPER*261204*1311*+149\r\nMA5*BOITIER*PARTIEL\r\nDXE*1*1\r\n";
const COMPLET = (n, vieux = false) => VA + (vieux ? POW(n).replaceAll("261204*1311", "220414*1512") : POW(n)) + "DXE*1*1\r\n";
const PORTE = "DXS*FAS000000001*VA*V1/6*1\r\nEA1*EGS*261204*1311\r\nDXE*1*1\r\n";
const R = [
  [D4, "2026-12-04 11:53:56+00", "boitier", COMPLET(10, true)],   // 1er relevé : 10 vieilles coupures (horloge au 14/04/2022)
  [D4, "2026-12-05 12:37:00+00", "boitier", COMPLET(0)],          // journal effacé (horloge réglée) : 0
  [D4, "2026-12-05 23:38:03+00", "machine", PORTE],               // porte ouverte (envoi de la machine)
  [D4, "2026-12-05 23:40:21+00", "boitier", COMPLET(1)],          // ← coupure 1 (00:40 heure belge)
  [D7, "2026-12-06 08:00:00+00", "boitier", ALLEGE(3)],           // autre machine : son propre journal
  [D4, "2026-12-06 21:37:47+00", "machine", PORTE],
  [D4, "2026-12-06 21:38:00+00", "boitier", ALLEGE(0)],
  [D4, "2026-12-06 21:48:04+00", "boitier", ALLEGE(2)],           // ← coupure 2
  [D4, "2026-12-06 21:49:00+00", "boitier", ALLEGE(2)],           // même relevé renvoyé (réponse perdue) : pas une coupure
  [D4, "2026-12-07 00:49:25+00", "boitier", COMPLET(2)],          // relevé complet du jour : même nombre
  [D4, "2026-12-07 22:33:41+00", "boitier", ALLEGE(0)],
  [D4, "2026-12-07 22:35:27+00", "boitier", ALLEGE(3)],           // ← coupure 3
  [D4, "2026-12-08 22:00:16+00", "machine", PORTE],
  [D4, "2026-12-08 22:02:32+00", "boitier", ALLEGE(4)],           // ← coupure 4 (message d'avant : la porte)
  [D7, "2026-12-08 23:00:00+00", "boitier", ALLEGE(3)],           // autre machine : rien de nouveau
  [D4, "2026-12-09 21:54:21+00", "machine", PORTE],
  [D4, "2026-12-09 21:56:12+00", "boitier", ALLEGE(5)],           // ← coupure 5
  [D4, "2026-12-10 06:23:38+00", "boitier", COMPLET(5)],
  [D4, "2026-12-10 10:01:00+00", "boitier", ALLEGE(0)],
  [D4, "2026-12-10 11:36:35+00", "boitier", ALLEGE(6)],           // ← coupure 6 (le boîtier s'était tu à 11:01 heure belge)
  [D4, "2026-12-10 11:46:32+00", "boitier", ALLEGE(0)],
];
for (const [d, t, role, raw] of R) await q("insert into public.device_reports (device_id, machine_id, raw, role, received_at) values ($1, (select machine_id from public.devices where id = $1), $2, $3, $4)", [d, raw, role, t]);
const avantReleves = (await q("select count(*)::int as n, sum(length(raw))::int as l from public.device_reports")).rows[0];

// ---------- v539.sql : toutes ses commandes (une par ligne) ----------
const V539 = lire("v539.sql").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("--"));
ok("v539.sql : une commande par ligne, chacune complète (finit par « ; »)", V539.length >= 10 && V539.every(l => l.endsWith(";")), V539.filter(l => !l.endsWith(";")));
for (const c of V539) await q(c);
await q("grant select, insert, update, delete on all tables in schema public to anon, authenticated");   // comme Supabase : droits de table par défaut…
for (const c of V539.filter(l => /^(revoke|grant) .* public\.ba_coupures/i.test(l))) await q(c);       // …puis ses propres droits

console.log("\n== 1. Reprise des coupures déjà reçues");
const bxl = "to_char(%s at time zone 'Europe/Brussels', 'DD/MM HH24:MI:SS')";
let rows = (await q(`select machine_id, ${bxl.replace("%s", "depuis")} as depuis, ${bxl.replace("%s", "retour")} as retour, total, boitier, machine, verifie, precis, (vu_at = retour) as vu from public.ba_coupures order by retour`)).rows;
const attendu = [["06/12 00:38:03", "06/12 00:40:21", 1], ["06/12 22:38:00", "06/12 22:48:04", 2], ["07/12 23:33:41", "07/12 23:35:27", 3],
  ["08/12 23:00:16", "08/12 23:02:32", 4], ["09/12 22:54:21", "09/12 22:56:12", 5], ["10/12 11:01:00", "10/12 12:36:35", 6]];
ok("exactement les 6 coupures de la machine #4 (heure belge), message d'avant → relevé qui la montre",
  rows.length === 6 && rows.every((r, i) => r.machine_id === "FAS-BXZRNPD" && r.depuis === attendu[i][0] && r.retour === attendu[i][1] && r.total === attendu[i][2]), rows);
ok("reprises : machine = oui, vérifiées, pas « précises » (pas le dernier signe de vie), boîtier inconnu, vu = relevé",
  rows.every(r => r.machine === true && r.verifie === true && r.precis === false && r.boitier === null && r.vu === true), rows);
for (const c of V539.filter(l => /^insert into public\.ba_coupures/i.test(l))) await q(c);
ok("relancée : aucun doublon", (await q("select count(*)::int as n from public.ba_coupures")).rows[0].n === 6);
const apresReleves = (await q("select count(*)::int as n, sum(length(raw))::int as l from public.device_reports")).rows[0];
ok("relevés pas touchés", apresReleves.n === avantReleves.n && apresReleves.l === avantReleves.l, [avantReleves, apresReleves]);
ok("boîtiers pas touchés", (await q("select count(*)::int as n from public.devices where info = '{}'::jsonb")).rows[0].n === 2);

console.log("\n== 2. Droits");
const comme = async (role, meta) => { await q("reset role"); await q(`set request.jwt.claims = '${JSON.stringify({ app_metadata: meta || {} })}'`); await q("set role " + role); };
for (const [nom, meta] of [["admin", {}], ["opérateur", { role: "operator" }]]) {
  await comme("authenticated", meta);
  let r = await essai("select id, depuis, retour from public.ba_coupures");
  ok(nom + " : lit les coupures (l'appli en fait des alertes)", r.ok && r.n === 6, r);
  r = await essai(`insert into public.ba_coupures (machine_id, retour) values ('FAS-BXZRNPD', now())`);
  ok(nom + " : n'ajoute pas de coupure", !r.ok, r);
  r = await essai("update public.ba_coupures set total = 0");
  ok(nom + " : ne modifie pas une coupure", !r.ok || r.n === 0, r);
  r = await essai("delete from public.ba_coupures");
  ok(nom + " : n'efface pas les coupures", !r.ok || r.n === 0, r);
}
await comme("anon");
let r = await essai("select id from public.ba_coupures");
ok("visiteur (anon) : rien", !r.ok || r.n === 0, r);
await q("reset role"); await q("set role service_role");
r = await essai(`insert into public.ba_coupures (device_id, machine_id, depuis, retour, vu_at, boitier, machine, verifie, total) values ('${D4}', 'FAS-BXZRNPD', now() - interval '1 hour', now(), now(), true, null, false, null) returning id`);
ok("fonction « ingest » (rôle service) : ajoute une coupure (valeurs par défaut : précise, non vérifiée)", r.ok && r.n === 1, r);
r = await essai(`update public.ba_coupures set verifie = true, machine = true, total = 7 where id = ${r.rows && r.rows[0] ? r.rows[0].id : 0}`);
ok("fonction « ingest » : la complète au relevé suivant", r.ok && r.n === 1, r);
await q("reset role");
const def = (await q("select precis, verifie from public.ba_coupures order by id desc limit 1")).rows[0];
ok("valeurs par défaut : precis = vrai", def.precis === true, def);
ok("l'autre machine (1er relevé allégé avec 3 coupures, puis les mêmes) : aucune coupure reprise (rien à quoi comparer)", (await q("select count(*)::int as n from public.ba_coupures where machine_id = 'FAS-7'")).rows[0].n === 0);
await q(`insert into public.ba_coupures (device_id, machine_id, retour) values ('${D7}', 'FAS-7', now())`);
await q(`delete from public.devices where id = '${D7}'`);
ok("un boîtier effacé emporte ses coupures (et rien d'autre)", (await q("select count(*)::int as n from public.ba_coupures")).rows[0].n === 7 && (await q("select count(*)::int as n from public.ba_coupures where machine_id = 'FAS-7'")).rows[0].n === 0);
// v5.39 : colonne notifie_at (coupure annoncée) — vide pour les reprises (la veille les annonce), ajoutée aussi à une table d'avant
ok("reprises : pas encore annoncées (notifie_at vide)", (await q("select count(*)::int as n from public.ba_coupures where notifie_at is null and precis = false")).rows[0].n === 6);
const ALTER = V539.filter(l => /^alter table public\.ba_coupures add column if not exists notifie_at timestamptz;$/.test(l));
ok("v539.sql : la colonne notifie_at est aussi ajoutée à une table créée avant elle (commande « add column if not exists »)", ALTER.length === 1, V539.filter(l => /notifie_at/.test(l)));
await q("alter table public.ba_coupures drop column notifie_at");
for (const c of ALTER) await q(c);
for (const c of ALTER) await q(c);   // relancée : sans effet
const col = (await q("select data_type from information_schema.columns where table_name = 'ba_coupures' and column_name = 'notifie_at'")).rows;
ok("colonne notifie_at remise (timestamptz), relancée sans erreur, données gardées", col.length === 1 && /timestamp with time zone/.test(col[0].data_type) && (await q("select count(*)::int as n from public.ba_coupures")).rows[0].n === 7, col);
await q("set role service_role");
r = await essai(`update public.ba_coupures set notifie_at = now() where precis = false and machine = true`);
ok("fonction « ingest » (rôle service) : note les coupures annoncées", r.ok && r.n === 6, r);
await q("reset role");
await comme("authenticated", {});
r = await essai("update public.ba_coupures set notifie_at = null");
ok("compte connecté : ne peut pas « désannoncer » une coupure", !r.ok || r.n === 0, r);
await q("reset role");
const idx = (await q("select indexname from pg_indexes where tablename = 'ba_coupures' order by 1")).rows.map(x => x.indexname);
ok("index par machine et par boîtier", idx.includes("ba_coupures_machine") && idx.includes("ba_coupures_device"), idx);
console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST OK");
if (ko) process.exit(1);
