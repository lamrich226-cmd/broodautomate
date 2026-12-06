import { PGlite } from "@electric-sql/pglite";
// Essai de supabase/v538.sql dans PostgreSQL en mémoire (PGlite), avec les règles d'accès de la vraie base (ba_state.sql,
// 4g-boitiers.sql, notifications-sauvegarde.sql). Données inventées.
// (1) table ba_main_diffs : lecture et ajout pour les comptes connectés, SEULEMENT pour la version actuelle de « main » ;
//     jamais modifiée ni effacée par un compte ; ménage automatique (300 dernières versions) ; rien pour un visiteur.
// (2) ménage de nuit du journal : seuls les jours de plus de 70 jours que « main » ne cite plus sont effacés.
// (3) règles du compte opérateur : il ne peut rien effacer ; l'admin (compte sans rôle) garde tous ses droits.
// node tests/sql/v538.test.mjs
import fs from "node:fs"; import path from "node:path";
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const db = new PGlite();
const q = async (s, p) => { try { return await db.query(s, p); } catch (e) { throw new Error(e.message + "\n  SQL: " + s.slice(0, 200)); } };
const essai = async (s, p) => { try { const r = await db.query(s, p); return { ok: true, n: /^\s*select/i.test(s) ? r.rows.length : (r.affectedRows != null ? r.affectedRows : r.rows.length), rows: r.rows }; } catch (e) { return { ok: false, err: e.message.slice(0, 140) }; } };
let ko = 0;
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c ? "" : " → " + JSON.stringify(x))); if (!c) ko++; };
for (const s of ["create role anon", "create role authenticated", "create role service_role", "create schema auth",
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$",
  "create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$",
  "grant usage on schema auth to authenticated, anon", "grant execute on all functions in schema auth to authenticated, anon"]) await q(s);
const lire = f => fs.readFileSync(RACINE + "/supabase/" + f, "utf8");
const lignes = f => lire(f).split("\n").map(l => l.trim()).filter(l => /^(create table|create policy|alter table .* enable row level security)/i.test(l));
for (const c of ["ba_state.sql", "4g-boitiers.sql", "notifications-sauvegarde.sql"].flatMap(lignes)) await q(c);
await q("grant usage on schema public to anon, authenticated");
await q("grant select, insert, update, delete on all tables in schema public to anon, authenticated");
// v538.sql : toutes ses commandes (une par ligne), sauf la tâche de nuit (pg_cron absent ici : sa requête est essayée à part)
const V538 = lire("v538.sql").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("--"));
const cron = V538.filter(l => /^select cron\.schedule/i.test(l));
ok("v538.sql : une seule tâche de nuit, après la copie de nuit (2 h 30 UTC) : 2 h 50 UTC", cron.length === 1 && /'ba-journal-menage', '50 2 \* \* \*'/.test(cron[0]), cron);
for (const c of V538.filter(l => !/^select cron\./i.test(l))) await q(c);
await q("grant select, insert, update, delete on all tables in schema public to anon, authenticated");   // comme Supabase : droits de table ; les RÈGLES filtrent
for (const c of V538.filter(l => /^(revoke|grant) .* public\.ba_main_diffs/i.test(l))) await q(c);     // ses propres droits, après ceux de Supabase
const comme = async (role, meta) => { await q("reset role"); await q(`set request.jwt.claims = '${JSON.stringify({ app_metadata: meta || {} })}'`); await q("set role " + role); };
const ADMIN = {}, OPE = { role: "operator" };

console.log("\n== 1. Changements de « main » (ba_main_diffs)");
await q("reset role");
await q(`insert into public.ba_state (id, version, data) values ('main', 5, '{"hp":{"evts":"e1|x","j2026-12-01":"j3|1|0"}}')`);
await comme("authenticated", ADMIN);
let r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (5, 4, '{"o":{"seq":{"=":12}}}', 'abc:10')`);
ok("admin : ajoute les changements de la version actuelle de main (5, depuis 4)", r.ok && r.n === 1, r);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (4, 3, '{}', 'tard:2')`);
ok("accepté : changements de la version 4 arrivés après l'écriture de la 5 (un autre appareil a écrit entre-temps)", r.ok && r.n === 1, r);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (6, 5, '{}', 'x')`);
ok("refusé : changements d'une version pas encore écrite (6)", !r.ok, r);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (5, 3, '{}', 'x')`);
ok("refusé : « de » qui n'est pas la version juste avant", !r.ok, r);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (5, 4, '{}', 'autre')`);
ok("refusé : une 2e ligne pour la même version (la 1re n'est jamais remplacée)", !r.ok, r);
r = await essai("select v, de, h from public.ba_main_diffs where v > 3 order by v");
ok("admin : relit les changements, dans l'ordre", r.ok && r.n === 2 && r.rows[0].h === "tard:2" && r.rows[1].h === "abc:10", r);
r = await essai("update public.ba_main_diffs set h = 'faux'");
ok("personne ne peut modifier un changement écrit", !r.ok || r.n === 0, r);
r = await essai("delete from public.ba_main_diffs");
ok("personne ne peut effacer les changements", !r.ok || r.n === 0, r);
await q("reset role"); await q("update public.ba_state set version = 6 where id = 'main'");
await comme("authenticated", OPE);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (6, 5, '{}', 'op:2')`);
ok("opérateur : ajoute aussi les changements de sa propre écriture (il écrit main : Remplir, retraits)", r.ok && r.n === 1, r);
r = await essai("select v from public.ba_main_diffs");
ok("opérateur : relit les changements (sinon il retéléchargerait tout main)", r.ok && r.n === 3, r);
await comme("anon");
r = await essai("select v from public.ba_main_diffs");
ok("visiteur sans compte : ne lit rien", !r.ok || r.n === 0, r);
r = await essai(`insert into public.ba_main_diffs (v, de, d, h) values (6, 5, '{}', 'x')`);
ok("visiteur sans compte : n'ajoute rien", !r.ok, r);
console.log("   ménage : 320 écritures de suite");
await q("reset role");
for (let v = 7; v <= 326; v++) { await q("update public.ba_state set version = $1 where id = 'main'", [v]); await q("insert into public.ba_main_diffs (v, de, d, h) values ($1, $2, '{}', 'x')", [v, v - 1]); }
r = await essai("select min(v) as mi, max(v) as ma, count(*) as n from public.ba_main_diffs");
ok("ménage automatique : les 300 dernières versions sont gardées (26 à 326)", r.ok && Number(r.rows[0].mi) === 26 && Number(r.rows[0].ma) === 326 && Number(r.rows[0].n) === 301, r.rows);
r = await essai("select count(*) as n from public.ba_main_diffs where v < 26"); ok("plus rien d'avant la version 26", r.ok && Number(r.rows[0].n) === 0, r.rows);
r = await essai("select prosecdef, proconfig from pg_proc where proname = 'ba_main_diffs_menage'");
const dr = await essai("select has_table_privilege('authenticated', 'public.ba_main_diffs', 'update') or has_table_privilege('authenticated', 'public.ba_main_diffs', 'truncate') as x");
ok("comptes de l'appli : ni modifier ni vider la table (droits retirés, pas seulement les règles)", dr.ok && dr.rows[0].x === false, dr.rows);
r = await essai("select prosecdef, proconfig from pg_proc where proname = 'ba_main_diffs_menage'");
ok("fonction de ménage : droits du propriétaire, chemin de recherche fixé (conseil de sécurité Supabase)", r.ok && r.rows[0].prosecdef === true && String(r.rows[0].proconfig).includes("search_path"), r.rows);

console.log("\n== 2. Ménage de nuit du journal rangé par jour");
await q("reset role");
const jour = n => { const d = new Date(Date.now() - n * 86400000); return "j" + d.toISOString().slice(0, 10); };
const vieuxCite = jour(80), vieux = jour(75), limite = jour(69), recent = jour(10);
await q(`update public.ba_state set data = $1 where id = 'main'`, [JSON.stringify({ hp: { evts: "e1", [vieuxCite]: "j1", [recent]: "j2" } })]);
for (const id of ["hist", "arch", "evts", vieuxCite, vieux, limite, recent, "jpas-un-jour"]) await q("insert into public.ba_state (id, data) values ($1, '{}') on conflict (id) do nothing", [id]);
const corps = /\$\$(.*)\$\$/.exec(cron[0])[1];
r = await essai(corps);
const reste = (await q("select id from public.ba_state order by id")).rows.map(x => x.id);
ok("effacé : seulement le jour de plus de 70 jours que main ne cite plus", r.ok && !reste.includes(vieux) && reste.length === 8, { r, reste });
ok("gardés : main, hist, arch, alertes, jour récent, jour de 69 jours, vieux jour encore cité par main, autre ligne", [ "main", "hist", "arch", "evts", vieuxCite, limite, recent, "jpas-un-jour"].every(x => reste.includes(x)), reste);

console.log("\n== 3. Compte opérateur (règles installées par v538.sql)");
await q("reset role");
const dev = (await q("insert into public.devices (name, machine_id, key_hash) values ('Boîtier 1', 'FAS-1', 'empreinte') returning id")).rows[0].id;
await q("insert into public.device_reports (device_id, machine_id, raw) values ($1, 'FAS-1', 'DXS*X\r\nDXE*1*1')", [dev]);
await q("insert into public.ba_demandes (device_id, machine_id) values ($1, 'FAS-1')", [dev]);
await comme("authenticated", OPE);
r = await essai("select id from public.device_reports"); ok("opérateur : lit les relevés (son appli en a besoin)", r.ok && r.n === 1, r);
r = await essai("delete from public.device_reports"); ok("opérateur : n'efface pas les relevés", r.ok && r.n === 0, r);
r = await essai("update public.devices set machine_id = 'FAS-9'"); ok("opérateur : ne change pas un boîtier de machine", r.ok && r.n === 0, r);
r = await essai("delete from public.devices"); ok("opérateur : ne supprime pas les boîtiers", r.ok && r.n === 0, r);
r = await essai("select id from public.ba_demandes"); ok("opérateur : pas de demandes « Lire maintenant »", r.ok && r.n === 0, r);
r = await essai("delete from public.ba_state"); ok("opérateur : n'efface aucune donnée de l'appli (main, parties rangées)", r.ok && r.n === 0, r);
r = await essai(`insert into public.ba_state (id, data) values ('j2026-12-02', '{"e":[]}')`); ok("opérateur : range quand même le journal (nouvelle ligne de jour)", r.ok && r.n === 1, r);
r = await essai(`update public.ba_state set data = '{"evs":[]}' where id = 'evts'`); ok("opérateur : met à jour les alertes rangées", r.ok && r.n === 1, r);
r = await essai("select jour from public.ba_state_backup"); ok("opérateur : ne lit pas les copies de nuit", r.ok && r.n === 0, r);
await comme("authenticated", ADMIN);
r = await essai("update public.devices set name = 'Boîtier 1 bis'"); ok("admin : change un boîtier", r.ok && r.n === 1, r);
r = await essai("select id from public.ba_demandes"); ok("admin : voit les demandes « Lire maintenant »", r.ok && r.n === 1, r);
r = await essai("delete from public.ba_state where id = 'j2026-12-02'"); ok("admin : peut effacer une ligne des données", r.ok && r.n === 1, r);
r = await essai("delete from public.device_reports"); ok("admin : peut effacer les relevés (ménage de 30 jours)", r.ok && r.n === 1, r);
const idx = (await q("reset role").then(() => q("select indexname from pg_indexes where indexname in ('device_reports_device_id', 'ba_notifications_device_id') order by 1"))).rows.map(x => x.indexname);
ok("index conseillés par Supabase : relevés et alertes par boîtier", idx.join(",") === "ba_notifications_device_id,device_reports_device_id", idx);
const pol = (await q("select count(*) as n from pg_policies where policyname like 'pas_operateur%'")).rows[0].n;
ok("8 règles opérateur, chacune une seule fois (v538.sql peut être relancé sans doublon)", Number(pol) === 8, pol);
for (const c of V538.filter(l => /^(drop policy|create policy "pas_operateur)/i.test(l))) await q(c);
const pol2 = (await q("select count(*) as n from pg_policies where policyname like 'pas_operateur%'")).rows[0].n;
ok("relancé : toujours 8 règles", Number(pol2) === 8, pol2);
console.log(ko ? "\n" + ko + " ÉCHEC(S)" : "\nTOUT EST OK");
if (ko) process.exit(1);
