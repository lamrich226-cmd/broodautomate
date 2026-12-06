import { PGlite } from "@electric-sql/pglite";
// Essai du 06/12/2026 — AUTORISATION : les règles d'accès TELLES QU'ELLES SONT dans la vraie base le 06/12/2026 (relues en lecture
// seule : règles « ALL to authenticated using (true) » de ba_state.sql et 4g-boitiers.sql, lecture admin de notifications-sauvegarde.sql,
// operateur-compte.sql PAS installé), dans une base PostgreSQL en mémoire (PGlite). Données inventées.
// Trois personnes : un visiteur sans compte, un INCONNU qui s'est créé un compte (inscriptions ouvertes), un opérateur.
// node tests/sql/droits0612.test.mjs
import fs from "node:fs"; import path from "node:path";
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const db = new PGlite();
const q = async (s, p) => { try { return await db.query(s, p); } catch (e) { throw new Error(e.message + "\n  SQL: " + s.slice(0, 160)); } };
const essai = async (s, p) => { try { const r = await db.query(s, p); return { ok: true, n: /^\s*select/i.test(s) ? r.rows.length : (r.affectedRows != null ? r.affectedRows : r.rows.length), rows: r.rows }; } catch (e) { return { ok: false, err: e.message.slice(0, 120) }; } };
let ko = 0; const res = [];
const ok = (n, c, x) => { console.log((c ? "  OK     " : "  ÉCHEC  ") + n + (c ? "" : " → " + JSON.stringify(x))); res.push({ n, ok: !!c }); if (!c) ko++; };
for (const s of ["create role anon", "create role authenticated", "create role service_role", "create schema auth",
  "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$",
  "create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$",
  "grant usage on schema auth to authenticated, anon", "grant execute on all functions in schema auth to authenticated, anon"]) await q(s);
const lignes = f => fs.readFileSync(RACINE + "/supabase/" + f, "utf8").split("\n").map(l => l.trim())
  .filter(l => /^(create table|create policy|alter table .* enable row level security)/i.test(l));
for (const c of ["ba_state.sql", "4g-boitiers.sql", "notifications-sauvegarde.sql"].flatMap(lignes)) await q(c);
// comme Supabase : les comptes « anon » et « authenticated » ont les droits de table ; ce sont les RÈGLES qui filtrent
await q("grant usage on schema public to anon, authenticated");
await q("grant select, insert, update, delete on all tables in schema public to anon, authenticated");
// données inventées
await q(`insert into public.ba_state (id, data) values ('main', '{"daily":{"2026-12-05":{"1":{"s":19,"r":57}}}}')`);
const dev = (await q("insert into public.devices (name, machine_id, key_hash) values ('Boîtier 1', 'FAS-1', 'empreinte-de-la-cle') returning id")).rows[0].id;
await q("insert into public.device_reports (device_id, machine_id, raw) values ($1, 'FAS-1', 'DXS*X\r\nVA1*300*1\r\nDXE*1*1')", [dev]);
await q("insert into public.ba_state_backup (jour, ligne, version, data) values ('2026-12-05', 'main', 1, '{}')");
const comme = async (role, meta) => { await q("reset role"); await q(`set request.jwt.claims = '${JSON.stringify({ app_metadata: meta || {} })}'`); await q("set role " + role); };
const bilan = {};

console.log("\n== Visiteur SANS compte (clé publique du site, pas connecté)");
await comme("anon");
let r = await essai("select data from public.ba_state"); ok("visiteur : ne lit pas les ventes", r.ok && r.n === 0, r);
r = await essai("select key_hash from public.devices"); ok("visiteur : ne voit pas les boîtiers", r.ok && r.n === 0, r);
r = await essai("update public.ba_state set data = '{}'"); ok("visiteur : ne peut rien modifier", !r.ok || r.n === 0, r);

console.log("\n== INCONNU qui s'est créé un compte (inscriptions ouvertes le 06/12/2026, compte sans rôle = traité comme l'admin)");
await comme("authenticated", {});
r = await essai("select data->'daily' d from public.ba_state where id = 'main'"); bilan.lit_ventes = r.ok && r.n === 1;
ok("inconnu : ne lit pas les ventes ni le chiffre d'affaires", !bilan.lit_ventes, r.rows);
r = await essai("select key_hash from public.devices"); ok("inconnu : ne voit pas l'empreinte des clés des boîtiers", !(r.ok && r.n === 1), r.rows);
r = await essai("select raw from public.device_reports"); ok("inconnu : ne lit pas les relevés bruts des machines", !(r.ok && r.n === 1), r.rows);
r = await essai("select jour from public.ba_state_backup"); ok("inconnu : ne lit pas les copies de sécurité", !(r.ok && r.n === 1), r.rows);
r = await essai("update public.ba_state set data = '{}' where id = 'main'"); ok("inconnu : ne peut pas effacer le contenu de l'appli", !(r.ok && r.n === 1), r);
r = await essai("delete from public.devices"); ok("inconnu : ne peut pas supprimer les boîtiers (et leurs relevés)", !(r.ok && r.n === 1), r);

console.log("\n== OPÉRATEUR (rôle « operator ») — règles operateur-compte.sql PAS installées dans la vraie base");
await q("reset role");
await q("insert into public.ba_state (id, data) values ('main', '{\"v\":1}') on conflict (id) do update set data = excluded.data");
const dev2 = (await q("insert into public.devices (name, machine_id, key_hash) values ('Boîtier 2', 'FAS-2', 'autre-empreinte') returning id")).rows[0].id;
await q("insert into public.device_reports (device_id, machine_id, raw) values ($1, 'FAS-2', 'DXS*X\r\nDXE*1*1')", [dev2]);
await comme("authenticated", { role: "operator" });
r = await essai("select jour from public.ba_state_backup"); ok("opérateur : ne lit pas les copies de sécurité", r.ok && r.n === 0, r);
r = await essai("delete from public.device_reports"); ok("opérateur : ne peut pas effacer les relevés (des relevés effacés ont mené aux fausses ventes du 04/12)", !(r.ok && r.n >= 1), r);
r = await essai("delete from public.ba_state where id = 'main'"); ok("opérateur : ne peut pas effacer toutes les données de l'appli", !(r.ok && r.n === 1), r);

console.log("\n== Même chose APRÈS operateur-compte.sql (déjà prêt dans le dépôt)");
await q("reset role");
await q("insert into public.ba_state (id, data) values ('main', '{\"v\":1}') on conflict (id) do nothing");
const dev3 = (await q("insert into public.devices (name, machine_id, key_hash) values ('Boîtier 3', 'FAS-3', 'troisieme') returning id")).rows[0].id;
await q("insert into public.device_reports (device_id, machine_id, raw) values ($1, 'FAS-3', 'DXS*X\r\nDXE*1*1')", [dev3]);
for (const c of lignes("operateur-compte.sql").filter(l => /^create policy/i.test(l))) await q(c);
await comme("authenticated", { role: "operator" });
r = await essai("delete from public.device_reports"); ok("avec operateur-compte.sql : l'opérateur ne peut plus effacer les relevés", r.ok && r.n === 0, r);
r = await essai("delete from public.ba_state where id = 'main'"); ok("avec operateur-compte.sql : ni effacer les données de l'appli", r.ok && r.n === 0, r);
r = await essai("select data from public.ba_state where id = 'main'"); ok("avec operateur-compte.sql : l'opérateur lit toujours tout « main » (ventes comprises, point 6 de l'audit du 23/11)", !(r.ok && r.n === 1), r.ok ? "lit " + r.n + " ligne" : r);
fs.writeFileSync(path.join(RACINE, "tests/sql/droits0612-resultats.json"), JSON.stringify(res, null, 1));
console.log(ko ? "\n" + ko + " ÉCHEC(S) (défauts trouvés)" : "\nTOUT EST OK");
