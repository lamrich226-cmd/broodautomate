-- ============================================================
-- Broodautomate v5.39 — à faire UNE fois, AVANT de publier la fonction « ingest » v5.39 et le site v5.39
-- (SQL Editor → coller → Run ; une commande par ligne).
-- Historique des COUPURES DE COURANT (table ba_coupures), rempli par la fonction « ingest » :
--   • le boîtier redémarre (son premier message après un démarrage porte « premier ») : il a perdu le courant (ou planté) ;
--     depuis = son dernier message avant ; retour = l'heure de son démarrage (heure du message − « up » secondes) ;
--     machine = la machine a-t-elle, elle aussi, noté une coupure dans son journal (vu dans le relevé qui suit) ;
--   • la machine note une coupure dans son journal (« MA5*POW OFF / POW ON ») sans que le boîtier ait redémarré :
--     depuis = le message d'avant ; retour = le relevé qui la montre.
-- L'heure ne vient jamais de la machine : son horloge est arrêtée (toutes ses coupures portent la même date).
-- Chaque coupure (pas un simple redémarrage du boîtier seul) est annoncée une fois sur les téléphones : la date, le début, la fin
-- et la durée au plus (colonne notifie_at).
-- Lecture pour les comptes connectés (admin et opérateur : l'appli en fait des alertes) ; seule la fonction « ingest » écrit.
-- Rien d'existant n'est modifié. Sans danger pour un appareil resté sur une ancienne version : il ne lit pas cette table.
-- ============================================================

-- 1. La table
create table if not exists public.ba_coupures (id bigint generated always as identity primary key, device_id uuid references public.devices(id) on delete cascade, machine_id text not null, depuis timestamptz, retour timestamptz not null, vu_at timestamptz not null default now(), boitier boolean, machine boolean, verifie boolean not null default false, total integer, precis boolean not null default true, cree_at timestamptz not null default now(), notifie_at timestamptz);

-- 1b. Coupure annoncée (notification envoyée) : heure de l'annonce ; vide = pas encore annoncée (la veille l'annonce : les anciennes
--     comprises, ensemble, en une seule notification). Pour une table créée avant cette colonne ; sans effet sinon.
alter table public.ba_coupures add column if not exists notifie_at timestamptz;

-- 2. Index : par machine (appli) et par boîtier (fonction « ingest »)
create index if not exists ba_coupures_machine on public.ba_coupures (machine_id, id);

-- 3.
create index if not exists ba_coupures_device on public.ba_coupures (device_id, id);

-- 4.
alter table public.ba_coupures enable row level security;

-- 5. Lecture pour les comptes connectés
drop policy if exists "coupures_lecture" on public.ba_coupures;

-- 6.
create policy "coupures_lecture" on public.ba_coupures for select to authenticated using (true);

-- 7. Rien pour un visiteur
revoke all on public.ba_coupures from anon;

-- 8. Lecture seulement (Supabase donne tous les droits par défaut sur une nouvelle table : on retire les autres)
grant select on public.ba_coupures to authenticated;

-- 9.
revoke insert, update, delete, truncate, references, trigger on public.ba_coupures from authenticated;

-- 10.
grant all on public.ba_coupures to service_role;

-- 11. Reprise des coupures déjà reçues : un relevé du boîtier dont le journal des coupures a changé (relevé allégé qui contient les
--     lignes des coupures en nombre différent du relevé d'avant — pas un relevé renvoyé à l'identique —, ou relevé complet qui en compte plus ;
--     jamais le tout premier relevé d'une machine : rien à quoi le comparer). depuis = le message reçu juste avant (pas forcément
--     le dernier signe de vie : precis = faux) ; retour = ce relevé. Ne refait jamais une ligne déjà là.
insert into public.ba_coupures (device_id, machine_id, depuis, retour, vu_at, boitier, machine, verifie, total, precis) select device_id, machine_id, depuis, retour, retour, null, true, true, n, false from (select r.*, lag(n) over (partition by machine_id order by id) as n_av from (select id, device_id, machine_id, received_at as retour, lag(received_at) over (partition by machine_id order by id) as depuis, (length(raw) - length(replace(raw, 'MA5*POW OFF', ''))) / 11 as n, raw like '%MA5*BOITIER*PARTIEL%' as partiel, raw like '%MA5*POW O%' as lignes, role is distinct from 'machine' and raw like '%VA1*%' as releve from public.device_reports) r where releve and (lignes or not partiel)) j where n_av is not null and ((partiel and n > 0 and n <> n_av) or (not partiel and n > n_av)) and not exists (select 1 from public.ba_coupures c where c.machine_id = j.machine_id and c.vu_at = j.retour);

-- ============================================================
-- RETOUR EN ARRIÈRE (les données de l'appli ne sont pas touchées ; la fonction « ingest » continue sans la table) :
-- drop table public.ba_coupures;
-- ============================================================
