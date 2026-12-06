-- ============================================================
-- Broodautomate v5.38 — à faire UNE fois, avant de publier le site v5.38 (une commande à la fois dans SQL Editor → Run).
-- (1) Les appareils ne téléchargent plus tout « main » à chaque changement : celui qui écrit « main » écrit aussi CE QUI A
--     CHANGÉ (table ba_main_diffs) ; les autres appliquent ces changements à leur copie et vérifient l'empreinte du résultat
--     (si elle ne correspond pas exactement, ou s'il manque une version, ils relisent tout « main », comme avant).
-- (2) Le journal est rangé par jour (lignes « jAAAA-MM-JJ » de ba_state) : chaque nuit, les jours de plus de 70 jours que
--     « main » ne cite plus sont effacés (l'appli garde 62 jours ; les copies de nuit les gardent encore 14 jours).
-- (3) Règles du compte opérateur (operateur-compte.sql) : un compte « operator » ne peut rien effacer ni changer aux boîtiers,
--     aux relevés, aux demandes « Lire maintenant », ni effacer les données de l'appli. Le compte admin (sans rôle) garde tout.
-- Sans danger pour un appareil resté sur une ancienne version : il ne lit ni n'écrit ces nouveautés.
-- ============================================================

-- 1. Changements de « main » : v = version après l'écriture, de = version d'avant, d = les changements, h = empreinte de « main » après
create table if not exists public.ba_main_diffs (v bigint primary key, de bigint not null, d jsonb not null, h text not null, cree_at timestamptz not null default now());

-- 2.
alter table public.ba_main_diffs enable row level security;

-- 3. Lecture pour les comptes connectés
drop policy if exists "diffs_lecture" on public.ba_main_diffs;
create policy "diffs_lecture" on public.ba_main_diffs for select to authenticated using (true);

-- 4. Ajout seulement pour une version de « main » déjà écrite (jamais pour une version future), depuis la version juste avant ;
--    une seule ligne par version (jamais remplacée), jamais modifiée ni effacée. (Un appareil peut écrire les changements de sa
--    version juste après qu'un autre a écrit la suivante : ils restent utiles.)
drop policy if exists "diffs_ajout" on public.ba_main_diffs;
create policy "diffs_ajout" on public.ba_main_diffs for insert to authenticated with check (v <= (select s.version from public.ba_state s where s.id = 'main') and de = v - 1);

-- 5.
revoke all on public.ba_main_diffs from anon;

-- 6. Lire et ajouter seulement (Supabase donne tous les droits par défaut sur une nouvelle table : on retire les autres)
grant select, insert on public.ba_main_diffs to authenticated;
revoke update, delete, truncate, references, trigger on public.ba_main_diffs from authenticated;

-- 7.
grant all on public.ba_main_diffs to service_role;

-- 8. Ménage automatique : on garde les 300 dernières versions
create or replace function public.ba_main_diffs_menage() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.ba_main_diffs where v < new.v - 300; return null; end $$;

-- 9.
revoke execute on function public.ba_main_diffs_menage() from public, anon, authenticated;

-- 10.
drop trigger if exists ba_main_diffs_menage on public.ba_main_diffs;

-- 11.
create trigger ba_main_diffs_menage after insert on public.ba_main_diffs for each row execute function public.ba_main_diffs_menage();

-- 12. Chaque nuit à 3 h 50 (heure belge en hiver), après la copie de nuit : jours du journal de plus de 70 jours, plus cités par « main »
select cron.schedule('ba-journal-menage', '50 2 * * *', $$delete from public.ba_state j where j.id ~ '^j[0-9]{4}-[0-9]{2}-[0-9]{2}$' and to_date(substr(j.id, 2), 'YYYY-MM-DD') < current_date - 70 and not coalesce((select (m.data -> 'hp') ? j.id from public.ba_state m where m.id = 'main'), false)$$);

-- 13. Index conseillés par Supabase (clés étrangères sans index) : effacer un boîtier efface ses relevés et ses alertes sans tout parcourir
create index if not exists device_reports_device_id on public.device_reports (device_id);

-- 14.
create index if not exists ba_notifications_device_id on public.ba_notifications (device_id);

-- 15 à 22. Compte opérateur (même contenu que operateur-compte.sql, étapes 2 et 3)
drop policy if exists "pas_operateur_devices_ajout" on public.devices;
create policy "pas_operateur_devices_ajout" on public.devices as restrictive for insert to authenticated with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_devices_modif" on public.devices;
create policy "pas_operateur_devices_modif" on public.devices as restrictive for update to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator') with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_devices_effacer" on public.devices;
create policy "pas_operateur_devices_effacer" on public.devices as restrictive for delete to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_releves_ajout" on public.device_reports;
create policy "pas_operateur_releves_ajout" on public.device_reports as restrictive for insert to authenticated with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_releves_modif" on public.device_reports;
create policy "pas_operateur_releves_modif" on public.device_reports as restrictive for update to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator') with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_releves_effacer" on public.device_reports;
create policy "pas_operateur_releves_effacer" on public.device_reports as restrictive for delete to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_demandes" on public.ba_demandes;
create policy "pas_operateur_demandes" on public.ba_demandes as restrictive for all to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator') with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');
drop policy if exists "pas_operateur_effacer_state" on public.ba_state;
create policy "pas_operateur_effacer_state" on public.ba_state as restrictive for delete to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'operator');

-- ============================================================
-- RETOUR EN ARRIÈRE (une commande à la fois ; les données de l'appli ne sont pas touchées) :
-- select cron.unschedule('ba-journal-menage');
-- drop table public.ba_main_diffs;            (l'appli relit alors tout « main », comme avant)
-- drop function public.ba_main_diffs_menage();
-- (règles opérateur : voir la fin de operateur-compte.sql)
-- ============================================================
