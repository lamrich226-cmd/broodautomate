> **État actuel (v5.40.1, 02/01/2027)** — à lire en premier ; les sections plus bas racontent l'historique version par version.
> - **Serveur `ingest-udp` v5.40.2 (02/01/2027, appli inchangée : v5.40.1)** — « Lire maintenant » ne lit plus la machine qu'une fois. Le boîtier répond en deux messages (le relevé complet, puis le résultat) ; entre les deux la demande était encore « attente » et le filet de sécurité renvoyait « lire N » : deuxième lecture, environ 10 s et un relevé de plus à chaque demande. Maintenant, un relevé complet reçu moins de 3 minutes après la demande compte comme la réponse. Le filet reste entier pour un signal de vie, une vente, un message de la machine, une demande plus ancienne, et pour le premier message d'un boîtier qui vient de démarrer.
>   - Boîtier Melrose téléversé en v2.0.1 le 02/01/2027 au soir : lectures, ventes, porte et mémoire bonnes sur la vraie machine.
> - **v5.40.1 (appli + serveur + boîtier v2.0.1, 02/01/2027)** — première publication réelle de la v5.40 : celle du 31/12 avait échoué (GitHub Pages refuse un lien `tests/node_modules` ajouté par erreur ; le site était resté en v5.39.9). **Marche avec les boîtiers v1.7 et v2.0.1** : les champs nouveaux (`diag`, `ram`, `secours`, `majr`) sont facultatifs, un message de la v1.7 donne exactement le même état qu'avant.
>   - Serveur : un relevé sans compteur de ventes lisible (`VA1`) ne sert plus de référence (fausses ventes) ; résultat d'une mise à jour à distance gardé (`majr`).
>   - Appli : type de machine (Power Lift / FAS 480) et programme v2.0.1 dans la fenêtre de la clé ; mémoire libre, derniers messages avant une panne ; alerte « code de secours utilisé » ; message clair si une nouvelle machine n'est pas enregistrée dans le cloud.
>   - Câble USB (Technique) : plus de NACK, arrêt propre après 5 erreurs du port. Il n'a **pas** les autres protections du boîtier v2 (pause de 700 ms, silence, code de secours) : éviter de lire la Power Lift par câble depuis l'appli.
>   - Boîtier v2.0.1 : compilé pour l'ESP32 sans avertissement, passage v1.7.0 → v2.0.1 essayé dans le simulateur ; installé à Melrose le 02/01/2027. Retour en arrière : serveur et appli, commit `62fe35c`.
>   - Essais ajoutés : `tests/ingest/boitiers.test.mts` (messages des vrais programmes v1.7.0 et v2.0.1, UDP et HTTPS) et `tests/v5401.mjs` (appli avec les deux boîtiers ; refuse un lien symbolique dans le dépôt). Les 836 relevés réels gardés donnent le même résultat avec l'ancien et le nouveau serveur.
> - **v5.40.0 (appli + serveur + boîtier v1.9, 31/12/2026)** — pannes « refuse l'accès » et « 10 START sans réponse » : programme du boîtier v1.9 (pause de 700 ms après ACK, plus de NACK, silence avant START, code de secours 02 01 00 00 après un refus, derniers messages et mémoire libre envoyés) ; programmes Power Lift et FAS 480 séparés dans la fenêtre de la clé ; alerte « code de secours utilisé ». Jamais mise en ligne (publication en échec) : remplacée par la v5.40.1.
> - **v5.39.9 (appli + serveur, 31/12/2026) — vérification de toute l'appli depuis que l'horloge de la machine marche** (pile changée le 30/12 ; demande d'Amor : « recompile toute l'application »). La v5.39 avait été écrite avec une horloge arrêtée ; quatre endroits comptaient encore dessus :
>   1. **Une coupure de courant = une seule alerte** (`js/reel.js`, `applyAudit` / `powerEvent`). La même coupure était notée deux fois : « Coupure de courant » (heures du boîtier, table `ba_coupures`) et « Coupure de courant enregistrée » (journal de la machine, `POWER_LOG`), comme le 31/12 à 01:41. Quand le serveur date les coupures du boîtier (`srvCut`), le journal de la machine ne fait plus d'alerte ; ses heures sans courant comptent toujours pour les jours anormaux (prévisions). Sans la table, ou par câble / clé USB : comme avant.
>   2. **Coupure de moins d'une minute** (câble, clé USB) : arrêt et retour à la même minute s'affichaient « son horloge était arrêtée ». Maintenant « moins d'une minute, vers … » (`evd_power_log_m`), sauf si l'horloge est vraiment arrêtée (la machine donne encore cette heure, ou plusieurs coupures ont la même).
>   3. **Journal des coupures plein (10)** (serveur, `powNouvelle` dans `ingest/index.ts`) : à partir de la 10e coupure, le serveur répondait « impossible à dire » (458 des 733 relevés gardés) : pas de notification si le relevé suivant était complet, et un redémarrage du boîtier seul ne se reconnaissait qu'à sa durée. Une coupure de plus change toujours les lignes du journal, sauf si les dix sont identiques (horloge arrêtée) : on compare donc les lignes (`pws`) et on retient si elles varient (`pwv`, état du boîtier). Rejoué sur les 733 relevés gardés : aucun résultat ne change (toutes les heures y étaient identiques).
>   4. **Température** (`suiviEvenements`, `EvaDts.nouveautes`) : une température était « déjà vue » si sa date et son heure l'étaient ; avec une horloge arrêtée, « trop chaud » pouvait passer inaperçu. La valeur compte aussi. (Jamais arrivé : 17,4 °C au plus, seuil 18 °C.)
>   Textes FR / NL / EN qui disaient « l'horloge de la machine est arrêtée » corrigés (`js/i18n-v539.js`). Essais : 6 cas ajoutés à `tests/v5390.mjs`, 14 à `tests/ingest/coupures.test.mts` ; `tests/parcours.mjs` accepte `MAINTENANT=…` (parcours fait au 01/01/2027 à 00:20). Rien à faire dans Supabase, à part repointer `ingest` sur le nouveau commit.
> - **v5.39.8 (serveur seulement, 31/12/2026) — porte affichée « ouverte » alors qu'elle est fermée** (signalé par Amor le 31/12 à 02:14, fausse alerte « porte ouverte depuis plus de 15 min » à 02:00). Dans `lireReleve` (`ingest/index.ts`), l'état de la porte = la plus récente des dates « EGS » (ouverte) et « EGT » (fermée) ; l'indicateur du capteur (`EA2*EGS`) ne servait qu'à dates égales. Tant que l'horloge de la machine était arrêtée, les dates étaient toujours égales : c'était donc toujours le capteur, et c'était juste. L'horloge marche depuis le 30/12 (pile changée) : les dates décident, et une porte refermée pendant que la machine est éteinte (31/12 : ouverte 01:39, coupure 01:41 → 01:42) n'écrit aucun « EGT » : elle restait « ouverte ». **Correction** : le capteur (`EA2*EGS`) passe d'abord ; les dates seulement s'il manque (message envoyé par la machine). Rejoué sur les 795 relevés gardés : 3 changent (30/12 04:45 deux fois, 31/12 01:43), tous de « ouverte » à « fermée ». Essais : 7 cas ajoutés à `logique.test.mts`, 3 à `flux.test.mts` (la nuit du 31/12 rejouée). Retour en arrière : commit `c18be9b67c655065ed0df3ff24095071e3e40926`.
> - **v5.39.7 (appli, 16/12/2026) — les jours passés (statistiques) ne se perdent plus, ne sont plus écrasés ni comptés deux fois** (demande d'Amor, après la correction des retraits du 30/11 et du 06/12 défaite par un appareil). « hist » (les jours passés : ventes, retraits, chargements… par jour) avait 3 défauts, tous reproduits avant d'être corrigés (`tests/v5397.mjs`, ajouté à la chaîne « tout ») :
>   1. **Appareil endormi** : « hist » s'écrivait sans contrôle, AVANT « main ». Un appareil resté en arrière-plan pendant un changement de jour envoyait sa vieille copie : correction faite ailleurs défaite, **ventes du soir d'un jour remplacées** (essai : 20 au lieu de 25).
>   2. **Vieux jour modifié jamais envoyé** : la signature de « hist » ne contient que les jours et histRev. Ventes d'un relevé traité plus de 2 jours après (personne n'a ouvert l'appli), action faite hors ligne envoyée plus tard, heures « machine vide » sur plusieurs jours : restaient sur l'appareil (essai : 7 ventes jamais arrivées dans la base).
>   3. **Comptées deux fois** : `assemble` mettait dans les données les MÊMES objets que la copie de la base gardée par l'appareil (`histCache`) ; relue après un conflit, elle contenait déjà la modification, refaite une 2e fois (essai : 38 au lieu de 31).
>   **Correction** (js/store-reel.js) : (a) `histCache` = l'historique CONFIRMÉ, toujours une copie (`setHistCache`, `assemble` copie les jours) ; (b) `split(…, conf)` : un jour passé va dans « hist » avec sa valeur CONFIRMÉE (dernier présent confirmé `baseObj`, sinon `histCache`) — jamais une modification pas encore confirmée —, et un jour passé modifié ici (différent de l'historique confirmé) voyage AUSSI dans le présent (écrit d'un coup, avec contrôle de version et la confirmation des actions) jusqu'au changement de jour suivant, où « hist » le reçoit ; (c) avant d'écrire « hist », relecture si la base a changé (1 petite requête, seulement quand « hist » change) ; (d) « hist » écrit avec contrôle de version (`saveHist(histVer, …)`, comme les archives ; refusé → relu → on recommence) ; (e) l'historique écrit devient « confirmé » seulement quand le présent qui le cite est écrit. (f) un envoi attend la fin d'une relecture de la base en cours (`push` attend `pullP`) et la version de « hist » est lue avec son contenu (`fetchHistRow`) : sans cela, deux relectures en même temps mélangeaient la version de l'une et le contenu de l'autre, et l'écriture avec contrôle passait avec un contenu périmé (trouvé par l'essai au hasard, corrigé avant publication). Aucun changement de format : les appareils encore en v5.39.6 continuent de marcher (leur écriture remet la version de « hist » à 1 : relue, puis réécrite) — **recharger l'appli sur chaque appareil après la publication** (un appareil en v5.39.6 qui écrit le présent pourrait retirer un vieux jour modifié pas encore passé dans l'historique).
>   Vérifié dans la vraie base le 16/12 : historique = journal, jour par jour, du 21/11 au 16/12 (aucune perte réelle à ce jour). Nouvel essai au hasard `tests/fuzz-sync.mjs` (3 appareils ; ventes du jour et en retard, retraits, réglages, alertes, changements de jour, sommeils, réseau coupé, réponses perdues, pages rechargées, corrections dans la base ; vérifie que rien n'est perdu ni compté deux fois et que tous les appareils ont les chiffres de la base) : sur la v5.39.6 il trouve des pertes dans 7 scénarios sur 8.
> - **v5.39.6 (appli, 16/12/2026) — les cartes du Dashboard « Machines en ligne » et la ligne « machine hors ligne » de « À faire aujourd'hui » se mettent aussi à jour tout de suite** (demande d'Amor, capture du 16/12 02:16 : en-tête vert 1/1 mais carte 0/1 pendant ~30 s). La v5.39.5 ne redessinait que l'en-tête ; la page elle-même attendait l'entretien de 30 s (`Live.check`). Maintenant, à la fin de `tour()` (js/boitiers.js), si l'état « en ligne » d'une machine a changé depuis le tour précédent, `BA.Store.ping()` redessine l'en-tête ET la page (admin et opérateur) — le même redessin que l'entretien fait déjà toutes les 30 s. Aucune requête Supabase en plus, aucune écriture, aucun effet sur le boîtier. Essais : carte à 1/1 au bout de 4 s au lieu de 35 s (admin et opérateur) ; aucun redessin en plus quand rien ne change ; boîtier muet → 0/1 tout de suite partout ; chaîne complète « tout » relancée.
> - **v5.39.5 (appli, 16/12/2026) — l'en-tête « En ligne : n/N » se met à jour tout de suite** (demande d'Amor) : il restait rouge 30 s à 1 min à l'ouverture, car personne ne le redessinait après la lecture des boîtiers (il attendait l'entretien de 30 s). `tour()` (js/boitiers.js) appelle maintenant `BA.Shell.refreshChrome()` à la fin. Aucune requête en plus, aucun effet sur les données ni sur le boîtier.
> - **v5.39.4 (appli, 15/12/2026) — coupure de courant ou redémarrage du boîtier : classé par la durée** (demande d'Amor, d'après les relevés du 13 et 14/12) : le boîtier met 3 à 6 s à redémarrer seul ; hors courant **20 s ou plus** = la machine (qui l'alimente) était coupée aussi. Quand la machine n'a pas pu le confirmer (`ba_coupures.machine` = null : journal « POW OFF » plein à 10 entrées et à l'horloge arrêtée, relevés allégés sans ce journal) : moins de 20 s → « Redémarrage du boîtier », sans alerte ; 20 s ou plus → alerte « Coupure de courant » (« coupure probable, la machine n'a pas pu le confirmer », `ev_cut_long`). Les anciennes alertes sont reclassées à l'affichage. Preuve relevée : le compteur EA309 n'avance pas après les coupures de 21:55 (13/12) et 23:20 (14/12). Fichiers : `js/boitiers.js`, `js/ui.js`, `js/i18n-v539.js`. Le serveur (`ingest` v5.39.2) n'a pas changé : il n'envoie toujours une notification que si la machine a confirmé (`machine = true`).
> - **v5.39.3 (appli, 15/12/2026) — un redémarrage du boîtier seul n'est plus une « coupure de courant »** (demande d'Amor) : l'appli ne crée l'alerte « Coupure de courant » que si la machine a, elle aussi, noté la coupure (compteur « POW OFF », `ba_coupures.machine = true`) ; les anciennes alertes où la machine n'a rien noté s'appellent maintenant **« Redémarrage du boîtier »** (titre `ev_POWER_BOX`, FR/NL/EN) et leur texte dit que la machine n'a noté aucune coupure ; la liste du détail du boîtier dit « redémarrage du boîtier (aucune coupure notée par la machine) ». Fichiers : `js/boitiers.js`, `js/ui.js`, `js/i18n-v539.js`. Aucun changement de données ni de serveur.
> - **v5.39.2 (serveur seulement, 12/12/2026) — un redémarrage du boîtier ne fait plus AUCUNE alerte** (demande d'Amor) : (1) l'alerte « le boîtier redémarre souvent » de la v5.39.1 est coupée (interrupteur `ALERTE_REDEMARRAGES = false` dans `ingest/index.ts`) ; (2) plus de notification « coupure de courant probable » quand la machine n'a pas, elle aussi, noté la coupure : un redémarrage du boîtier seul ou « machine inconnue » est noté dans l'historique (Technique → Boîtiers 4G) et traité en silence (`notifie_at` rempli) ; (3) une vraie coupure (boîtier ET machine, ou machine seule) prévient toujours. Limite connue : si la machine reste muette plus de 30 min après une vraie coupure, rien ne prévient. Cause probable des redémarrages toutes les ~12 h (11–12/12) : la sécurité du programme du boîtier (redémarrage si aucun envoi « réussi » pendant 12 h), sans doute parce que le « ok » du serveur n'arrive pas au boîtier ; non corrigé (demande une modification du programme du boîtier, sur place). Aucun changement de l'appli ni du boîtier.
> - **v5.39.1 (serveur seulement, 11/12/2026) — alerte « le boîtier redémarre souvent »** : si le BOÎTIER redémarre tout seul (la machine n'a pas été coupée) 3 fois en 24 h, la fonction `ingest` (veille, toutes les 15 min) envoie UNE alerte « Melrose : le boîtier redémarre souvent » avec les heures et la piste (alimentation du boîtier, signal 4G, antenne). Un redémarrage isolé n'envoie rien : il reste dans l'historique (Technique → Boîtiers 4G, « Coupures de courant et redémarrages »). Type de notification `info` (catégorie « Boîtier » des réglages), clé `redem|boîtier|heure du plus ancien des redémarrages` : jamais deux fois la même série. Aucun changement de l'appli ni du programme du boîtier ; `ingest` seul est redéployé (commit indiqué dans la fonction).
> - **v5.39.0 (publiée le 11/12/2026) — coupures de courant : depuis quand, jusqu'à quand, combien de temps, et une notification pour chacune** (rapport : projet claude.ai, `claude/handoff-v539-coupures.md`). L'horloge de la machine #4 est arrêtée (toutes ses coupures datées du 04/12/2026 13:11) : **l'heure vient du boîtier**. (1) **Serveur (`ingest`)** : nouvelle table **`ba_coupures`** ; à chaque redémarrage du boîtier (« premier », « up » = secondes depuis le démarrage) : dernier signe de vie (son dernier message d'avant) et retour du courant (son démarrage) ; au relevé qui suit, la machine a-t-elle, elle aussi, noté la coupure (lignes `MA5*POW OFF/ON` qui changent ; empreinte des lignes : un relevé renvoyé à l'identique ne compte pas ; journal plein = « probable ») ; coupure de la machine seule (boîtier resté allumé) : entre le message d'avant et le relevé qui la montre ; redémarrage du boîtier SEUL : noté, sans alerte ni notification. Jamais une raison de refuser l'envoi du boîtier. (2) **Une notification par coupure** (type « coupure », réglage « Pannes, coupures et alertes ») : **la date, le début, la fin, la durée au plus** et ce qui a été coupé, ex. « Le 10/12 entre 21:52:08 et 21:53:48 (1 min 40 s au plus) : boîtier et machine sans courant. » — à la seconde sous 1 h, à la minute au-delà ; début arrondi vers le bas, fin vers le haut : la vraie coupure est toujours DANS la fenêtre. Chaque coupure est annoncée **une fois** (colonne **`notifie_at`**) ; la veille (toutes les 15 min) annonce celles qui ne l'ont pas encore été — **les anciennes comprises** — ensemble : **une seule notification sur le téléphone qui les donne toutes**, la plus récente d'abord (« Melrose : 7 coupures de courant » ; texte jusqu'à 1 000 signes, sinon « … et N de plus » ; `sw.js` coupe aussi à 1 000), et une ligne par coupure dans la cloche. Une annonce ratée est reprise à la veille suivante. (3) **Appli** : alerte « Coupure de courant » par coupure (mêmes heures et même durée que la notification), active 6 h puis réglée d'elle-même ; Technique → Boîtiers 4G → détail : « Coupures de courant et redémarrages ». Les coupures sans heure du journal de la machine ne font plus leur propre alerte (relevés 4G, table présente). FR / NL / EN. (4) **Mise en place, dans cet ordre** : `supabase/v539.sql` (table, colonne `notifie_at`, reprise des coupures déjà reçues), puis la fonction `ingest` (fichier-pointeur au nouveau commit, « Verify JWT » désactivé ; `ingest-udp` inchangée), puis le site. Le boîtier (`lilygo/`) ne change pas. Tests : `tests/ingest/coupures.test.mts` (dont les 8 vraies coupures du 05/12 au 10/12, notification déchiffrée comme sur l'iPhone), `tests/sql/v539.test.mjs`, `tests/v5390.mjs`. Mise en place (faite le 10/12 et le 11/12/2026 vers 3 h) : copies complètes de `ba_state` dans `ba_state_avant_v539` (10/12) et `ba_state_avant_v539_pub` (11/12, juste avant la publication ; lisibles seulement par le service, à effacer quand la v5.39 est vérifiée) ; `supabase/v539.sql` (table et reprise le 10/12, colonne `notifie_at` le 11/12) ; coupure du 10/12 au soir ajoutée à la main avec les heures du boîtier (dernier signe de vie 21:52:08, redémarrage 21:53:47) ; fonction `ingest` v18 = **même ligne d'import au commit figé `d3bfc08`** (les 4 fichiers servis par jsDelivr vérifiés par empreinte MD5 ; « Verify JWT » désactivé ; retour en arrière : même ligne au commit `2153030`) ; `ingest-udp` inchangée (v8, commit `2153030`) ; puis le site (fichiers en ligne vérifiés par empreinte). Les 7 coupures d'avant ont été annoncées le 11/12 à 03:13, en une notification.
> - **v5.38.0 (publiée le 06/12/2026) — essais du 06/12 : 4 défauts des ventes corrigés, rien ne se perd, et beaucoup moins de données téléchargées** (rapport : projet claude.ai, `claude/tests-06-12-2026.md`). (1) **Ventes** : un relevé aux compteurs plus bas n'est **jamais** pris comme relevé de départ (il est ignoré, alerte « Compteurs de la machine en baisse » ; un nouveau départ n'est adopté qu'après 3 relevés plus bas sur au moins 6 h : « Nouveau point de départ ») ; si le relevé de départ a été effacé, l'appli repart des totaux qu'elle connaît ; **contrôle de bon sens** : jamais plus de ventes que la place de la machine et le temps écoulé ne le permettent (≥ 15 s par vente) → alerte « Ventes impossibles ignorées », rien compté ; une sélection absente du relevé de départ n'est comptée que si ses ventes tiennent dans sa place ; un vieux relevé de la clé USB n'est plus gardé comme départ. Le 04/12 rejoué : **1 vente au lieu de 1 171**. (2) **Remplir** : un chargement (ou un retrait) fait hors ligne pendant que l'admin annulait ce Remplir est **gardé** dans le stock, avec l'alerte « Chargement gardé » (avant : refusé sans message, 18 pains « disparus »). (3) **Alertes** : une alerte archivée ou supprimée ne laisse plus la machine en « erreur » ; bouton **« ✔ Réglée »** pour une erreur que la machine garde « active ». (4) **« Se déconnecter »** efface la copie gardée dans le navigateur (avertit s'il reste des changements pas encore envoyés). (5) **Jours toujours à l'heure belge**, quel que soit le fuseau de l'appareil. (6) **Serveur** : `ingest-udp` n'envoie « ok » au boîtier et n'efface les morceaux qu'**après** l'enregistrement par `ingest` (un relevé UDP n'est plus perdu si `ingest` tombe en panne ; un réessai pendant l'enregistrement n'a pas d'accusé) et garde le jeton 1NCE pendant sa validité ; `ingest` **répond au boîtier d'abord** et envoie les notifications ensuite (`EdgeRuntime.waitUntil`). (7) **Moins de données téléchargées** (les 3 étapes) : les alertes réglées depuis plus de 2 jours sont rangées dans la ligne **`evts`** ; le **journal est rangé par jour** (lignes **`jAAAA-MM-JJ`**, heure belge) : **62 jours gardés** sans le plafond de 20 000 mouvements, seuls les jours qui changent sont relus ; `main` cite chaque partie rangée avec sa signature (`main.hp`), chaque partie est écrite avec contrôle de version et deux écritures croisées sont réunies élément par élément ; **seuls les changements de `main` sont téléchargés** (table **`ba_main_diffs`**, résultat contrôlé par empreinte, sinon relecture complète comme avant) ; au redémarrage, `main` n'est plus retéléchargé (copie exacte de la dernière visite + changements) ; **rien n'est téléchargé quand l'appli est cachée** ; **une seule requête** pour les relevés de toutes les machines. Sur les vraies données (répétition du 06/12, lecture seule) : ventes par jour identiques sur les 22 jours, 610 mouvements avant et après, `main` 109 Ko → 72 Ko, une vente = 248 octets au lieu de tout `main`. En mémoire et à l'écran rien ne change (pages admin et opérateur identiques au caractère près). Un appareil resté sur une ancienne version n'abîme rien (ce qu'il range encore dans `hist` est repris). (8) **Compte opérateur** : règles installées (un opérateur ne peut rien effacer ni changer aux boîtiers, aux relevés, aux demandes « Lire maintenant »). Mise en place (faite le 06/12/2026 vers 11 h) : copie de toutes les lignes de `ba_state` dans `ba_state_avant_v538` (lisible seulement par le service ; à effacer quand la v5.38 est vérifiée), `supabase/v538.sql`, fonctions `ingest` (v17) et `ingest-udp` (v8), puis le site. **Les deux fonctions importent leur code du dépôt GitHub au commit figé `2153030`** (par jsDelivr, octet pour octet les fichiers essayés : vérifié par empreinte MD5) : pour une nouvelle version, publier le code puis redéployer la même ligne d'import avec le nouveau n° de commit. Répétition sur les vraies données : fonction temporaire `repetition-v538`, désactivée (peut être supprimée dans Supabase → Edge Functions) ; branche `repetition-v538` du dépôt (code seulement, peut être supprimée). Copies de nuit : toutes les lignes sont copiées (la page Technique compte les nuits par la ligne `main`) ; pour restaurer une nuit, voir la fin de `supabase/notifications-sauvegarde.sql`. Tests : `tests/v5380.mjs`, `tests/essais0612.mjs`, `tests/sql/v538.test.mjs`, `tests/ingest/panne0612.test.mts`, `tests/ingest/reponse0612.test.mts`.
> - **v5.37.0 — relevés ALLÉGÉS du boîtier v1.7 (moins de data 4G) + copie de secours complète (v5.36.4)** : (1) **Boîtier v1.7** (`lilygo/`, guide : `lilygo/LISEZMOI.md`) : après un premier relevé complet, le boîtier n'envoie plus que ce qui a changé : les **compteurs de ventes toujours complets** (ID1, ID5, VA1, DA2, PA1, PA2, LA1, EA3 : aucune vente ne peut se perdre), les **groupes d'événements nouveaux ou changés** (EA1 + EA2, MA5*ERROR, coupures MA5*POW, EA7), la **température** si elle a bougé de 1 °C (une seule ligne, la plus récente) et la ligne `MA5*BOITIER*PARTIEL`. Ce que le serveur a déjà reçu est gardé dans la **mémoire permanente de l'ESP32** (NVS) : elle tient après une coupure de courant et n'avance qu'à la confirmation du serveur (un relevé perdu repart avec le suivant). **Relevé complet** : première lecture, mémoire vide ou d'une autre machine (n° + modèle de la ligne ID1), compteurs qui reculent, événement disparu du journal, « Lire maintenant », « Flux brut » et au moins une fois par jour. Machine lue toutes les **2 min** au lieu de 30 s (`SURVEILLE_VENTES_SEC 120`), relevé de contrôle toutes les **6 h** (`RELEVE_CONTROLE_MIN 360`). Sur le vrai relevé de la Power Lift : **2,9 Ko → 1,6 Ko** pour une vente (−45 %) ; le journal (~1,3 Ko) n'est plus renvoyé. `RELEVE_ALLEGE 0` dans `config.h` = comme la v1.6 ; commande `oublie` du Moniteur série = mémoire effacée. Un ancien `config.h` (v1.6.x) se compile tel quel (réglages v1.7 par défaut). (2) **Appli** : chaque machine garde la mémoire de ses événements (`evm`, `BA.Reel.suiviEvenements`, relevés 4G ET câble) : un relevé allégé ne fait ni disparaître ni revenir de vieux événements ; ventes, stock, alertes et porte identiques à ceux des relevés complets (essayé de bout en bout dans la vraie appli). La fonction `ingest` ne change pas (mêmes notifications, même porte : essayé avec sa vraie lecture des relevés). **Ordre obligatoire : publier la v5.37.0 AVANT de téléverser un boîtier v1.7** (une appli plus ancienne prendrait de vieux événements pour des nouveaux au relevé complet du jour). (3) **v5.36.4 — copie de secours** : Technique → Système → « Télécharger une copie » contient maintenant TOUT ce qui ne se retrouve pas ailleurs : état de l'appli (machines, pains chargés et mis, ventes par jour, journal, réglages, archives), relevés des machines (`audits`), alertes envoyées, boîtiers (SANS leur clé secrète), demandes « Lire maintenant », et un résumé (nombres) ; à garder dans un endroit privé, jamais dans GitHub. Aucune commande SQL, rien à déployer sur Supabase. Tests : `tests/v5370.mjs`, `tests/v5364.mjs`, `lilygo/essais/test_allege.mjs`, `lilygo/essais/test_allege_sim.mjs`.
> - **v5.36.3 (publiée le 28/11/2026) — les vieux Remplir rangés dans des « archives » (rien ne change à l'écran)** : la ligne `main` de `ba_state` (retéléchargée par chaque appareil ouvert à chaque changement) gardait TOUS les Remplir, jusqu'à 300 (~1,7 Ko chacun) : elle aurait grossi d'environ 5 Ko par jour. Maintenant les Remplir terminés depuis plus de **7 jours** vont dans une 3e ligne, **`arch`**, écrite seulement quand elle change et **avec contrôle de version** (un appareil en retard ne peut pas l'écraser) ; dans `main` restent les Remplir en cours, ceux des 7 derniers jours et **le dernier de chaque machine** (la fonction serveur `ba_stock_machine` lit `main` pour les alertes de rupture : même résultat, essayé dans PostgreSQL). En mémoire l'appli remet tout ensemble (même liste, même ordre) : Détails machine, rentabilité, prévisions, commandes et Historique n'y voient aucune différence (ils n'utilisent d'ailleurs pas les Remplir, sauf la liste des Remplir de chaque machine). **Les archives ne font que grandir** (un Remplir qui y est y reste ; seul le plafond de 300 fait sortir les plus vieux) : deux appareils aux horloges un peu différentes ne peuvent pas le faire disparaître. Copie de l'appareil : `arch` dans IndexedDB ; démarrage sans réseau sans cette copie → les archives ne sont jamais réécrites avant d'avoir été relues. Un appareil resté sur une version plus ancienne ne lit ni n'écrit `arch` : il ne voit que les Remplir récents jusqu'à son rechargement, sans rien abîmer (essayé avec la vraie v5.36.2). Copies de nuit : la 3e ligne est copiée aussi (la page Technique lit maintenant 60 lignes). Aucune commande SQL à passer. Test : `tests/v5363.mjs`.
> - **v5.36.2 (publiée le 28/11/2026) — corrections de l'audit complet du 28/11** (rapport : projet claude.ai, `claude/audit-28-11-2026.md`) : (1) **« 📅 Changer la date » : échanger les dates de deux lots** d'une même sélection gardait TOUT le pain à une seule date (au 1er changement les deux lots se rejoignaient, le 2e ne trouvait plus son lot ; ex. 3 pains de 50 h devenus « 10 h », donc plus signalés « à retirer »). Maintenant toutes les dates de la fenêtre changent ensemble (`BA.Actions.setLotDates`, une seule modification, refaite telle quelle si elle a été faite sans réseau), puis les lots sont rangés une fois ; deux lots mis à la même minute se rejoignent toujours (règle habituelle). (2) **Notification touchée** (iPhone, ordinateur) : `sw.js` ramène la fenêtre de la BONNE appli (admin ou opérateur) au lieu de la première ouverte. (3) Serveur, **facultatif** : `supabase/v5362.sql` — la tâche « veille » attend 15 s au lieu de 5 s (fausses erreurs « Timeout of 5000 ms » dans le journal, la fonction faisait pourtant son travail) et deux règles de lecture écrites comme le conseille Supabase (même effet). Nouveau test permanent **`tests/parcours.mjs`** (`npm run parcours`, ~12 min) : toutes les pages admin et opérateur, onglets, filtres, sections, FR/NL/EN, téléphone/ordinateur, clair/sombre, appli vide, changement de langue en cours d'utilisation, Remplir de bout en bout ; il cherche erreurs JavaScript, textes non traduits, « undefined »/« NaN », débordements sur téléphone. Tests : `tests/v5362.mjs`, `tests/sql/v5362.test.mjs`.
> - **v5.36.1 (publiée le 27/11/2026) — changer la date d'un pain depuis « Stock en tableau »** (Produits / Stock, admin ET opérateur) : la date du plus vieux pain de chaque sélection devient un bouton 📅 ; il ouvre « 📅 Changer la date » avec TOUS les lots de la sélection (nombre de pains, âge, « à retirer » / gardé / invalide) et une case date pour chacun. Seules les dates changées sont enregistrées (`BA.Actions.setLotDate`, comme dans Détails machine → Lots), chacune notée dans l'Historique avec QUI l'a changée (Admin / Opérateur) ; date dans le futur ou incomplète refusée ; même date (à la minute) qu'un autre lot = un seul lot. Appli opérateur sur téléphone (tableau en cartes) : un seul bouton, sur la ligne « plus ancien lot ». Et dans Détails machine → Lots (téléphone, cartes) : les lots d'une même sélection sont dans un seul cadre bleu, chaque carte redit « 19 lot 2/2 » et le pain (sur ordinateur, tableau inchangé). Test : `tests/v5361.mjs`.
> - **v5.36.0 — alerte « plus de pain X », alerte à chaque vente, et choix des notifications par appareil** : (1) quand un type de pain est épuisé (toutes ses sélections à 0), la fonction `ingest` envoie « plus de pain gris » ; si TOUTES les sélections sont vides : « machine vide » (une seule notification, pas une par type). (2) **une notification par relevé qui contient des ventes** (« 3 ventes — 3 × pain gris, 2 × sandwich — 7,00 € »), jamais pour les comptes opérateur. (3) dans la cloche (admin) et dans « Plus » (opérateur, sans la case ventes) : **« Choisir mes notifications »** = 5 cases (chaque vente, rupture de pain, pannes/alertes, porte, boîtier muet) ; le choix est gardé **sur l'appareil** ET envoyé au serveur (`ba_push_tokens.prefs`, fonctions `ba_prefs` / `ba_prefs_lire`) pour que le téléphone appli fermée le respecte ; la cloche ne télécharge même plus ce qui est coupé. **Le serveur calcule le stock** (`ba_stock_machine` + `supabase/functions/ingest/ventes.ts`) : stock enregistré dans l'appli − ventes depuis le relevé de référence (il regarde les 48 derniers relevés, ≈ 2 jours au rythme d'un relevé par heure ; les pains ajoutés dans l'appli sont nommés par leur nom, jamais par leur identifiant « c… ») ; **dans le doute il se tait** (pas de référence, intervention ouverte, lecture par câble, compteurs qui reculent, sélection nouvelle, stock négatif) : mieux vaut une alerte manquée qu'une fausse. Mise en place (après « Publie » seulement) : `supabase/v5360.sql` (8 commandes, une à la fois) puis la fonction `ingest` en **4 fichiers** : `index.ts`, `ventes.ts`, `fenetre.js`, `evadts-parser.js` (le dernier est une copie exacte de `js/evadts-parser.js`, un test vérifie l'identité). Avec seulement `index.ts`, tout marche comme avant (sans ventes ni ruptures). Tests : `tests/v5360.mjs`, `tests/sql/v5360.test.mjs`, `tests/ingest/ventes.test.mts`, `tests/ingest/ventes-flux.test.mts`.
> - **v5.35.0 — étape facultative « Placements » dans Remplir (appli opérateur)** : entre le retrait et le chargement, l'appli conseille de **déplacer le vieux pain** (plus de 24 h, réglage `settings.placeHours`) vers la sélection **du même type de pain** qui **se vend le mieux** (classement tiré du journal des ventes, 28 derniers jours ; il faut de la place libre ; jamais un pain « gardé une fois » devenu invalide). L'opérateur touche **« Fait, j'ai déplacé »** (une ligne `mv` est écrite au journal, le pain **garde sa date** de livraison) ou **« Ignorer »**, ou continue sans rien faire : **toujours facultatif**. L'écran n'apparaît **que s'il y a au moins un conseil** ; sinon on va droit au chargement. Tant que l'historique est court (moins de 7 jours ou 50 ventes) l'écran dit que le conseil est **indicatif et pas vraiment nécessaire pour l'instant** ; il devient utile avec un bon historique. L'opérateur ne voit **aucun chiffre de vente** (seulement « la sélection 15 se vend mieux que la 11 »). La barre des étapes passe à **4** (Inventaire, Retrait, Placements, Chargement) ; en interne l'étape enregistrée « 3 » reste le chargement (rien de renuméroté : un Remplir commencé avant continue sans changement). « Retour » depuis le chargement rouvre d'abord les Placements sans défaire le retrait. Nouveaux fichiers : `js/placements.js` (logique), `js/i18n-v5350.js` (FR/NL/EN), test `tests/v5350.mjs`. Rien dans la machine, le boîtier LILYGO ni les données réelles.
> - **v5.35.0 — « conseil de rupture »** (même version) : si un type de pain est **épuisé sur au moins 3 jours différents des 14 derniers jours, en général avant 18 h** (d'après les alertes « Plus de pain … » de l'appli, `js/ruptures.js`), l'appli conseille d'en charger plus : dans le **Chargement de l'appli opérateur** (tableau et vue Machine), un encadré « Conseil : pain souvent épuisé » dit « charge ces sélections au maximum (11, 15, 19 : 6 places libres) » ou, si elles sont déjà pleines, « pense à ajouter une sélection de ce pain » ; dans le **plan de commande de l'admin**, un encadré « Conseils de rupture » par machine avec un bouton « Passer #N « à fond » ». Toujours un simple conseil (rien d'obligatoire) ; indicatif tant que l'historique a moins de 7 jours. Réglages facultatifs : `settings.ruptureMinDays` (3), `settings.ruptureBefore` (18 h). Limite : l'appli ne garde que 400 alertes, un conseil ne repose donc que sur les ruptures encore retrouvées.
> - **v5.34.7 — les comptes opérateur reçoivent aussi les alertes** : le serveur (`ingest` v15) envoie à **tous** les appareils inscrits (admin ET opérateur) ; dans l'appli opérateur, onglet « Plus » : bouton « Recevoir les alertes sur cet appareil » (iPhone installé sur l'écran d'accueil, ordinateur). L'appli opérateur n'a toujours pas de cloche ni de liste d'alertes : les notifications seules.
> - **v5.34.6 — notifications sur iPhone et ordinateur, appli fermée (Web Push)** : jusqu'ici seule l'appli Android (Firebase) sonnait ; l'iPhone ne voyait les alertes qu'appli ouverte. Maintenant : `sw.js` (service worker, **sans cache** : l'appli se met à jour comme avant), bouton « Recevoir les alertes sur cet appareil, même appli fermée » dans la cloche 🔔 (geste obligatoire sur iPhone), `manifest.webmanifest` + balises iPhone pour la page admin (la page opérateur les avait déjà). L'abonnement du navigateur est inscrit avec `ba_jeton` (appareil `web-ios` / `web`, plus la page `index.html` ou `operateur.html` à rouvrir au toucher). La fonction `ingest` envoie en Web Push (RFC 8291 + VAPID RFC 8292, **sans bibliothèque**, Web Crypto) en plus de Firebase ; adresses d'envoi limitées à Apple, Google, Mozilla, Microsoft ; abonnement mort (404/410) retiré. **Clés VAPID : créées toutes seules** par `ingest` (tâche de 15 min) dans la table `ba_vapid` (illisible pour tous les comptes) — rien à copier, aucun secret. **À faire pour l'activer** : `supabase/web-push.sql` (7 commandes), redéployer `ingest` (Verify JWT désactivé), publier l'appli ; sur chaque iPhone : supprimer l'ancienne icône, rouvrir la page dans Safari, « Sur l'écran d'accueil », ouvrir depuis l'icône, cloche → Activer. iOS 16.4 minimum. Un compte « opérateur » ne reçoit jamais d'alertes (comme avant). Tests : `sql/web-push.test.mjs`, `ingest/webpush.test.mts` (chiffrement vérifié par `http_ece`, la bibliothèque de web-push), `v5346.mjs`.
> - **v5.34.5 — alerte « plus de pain X »** : l'alerte « Sélection N vide » n'est plus créée (un même pain est souvent dans plusieurs sélections). Nouvelle alerte `TYPE_EMPTY` « Plus de pain gris » quand TOUTES les sélections d'un pain sont à 0 dans une machine ; réglée dès qu'une sélection de ce pain en a de nouveau ; machine entièrement vide = une seule alerte « Machine vide » ; si la machine vend un pain que l'appli croit fini, l'alerte est réglée et « stock inconnu » prend le relais. Tableau de bord et cartes de l'opérateur : puce « Plus de : pain gris », état « Pain en rupture » (avant : « Sélection vide »). Les anciennes alertes « Sélection N vide » restent lisibles. Rien n'est converti dans les données. Serveur (`ingest`, préparé, déployé seulement avec l'accord d'Amor) : à l'ouverture de la porte, lit seulement le réglage « porteNotif » au lieu de toutes les données (~100 Ko).
> - **v5.34.4 — audit du 23/11** : l'assistant « Remplir » suit les autres appareils (fermé, annulé ou avancé ailleurs → il le dit, rien n'est enregistré) ; avertissement « Remplir déjà ouvert sur un autre appareil » (continuer / annuler et recommencer, qui et quel appareil) ; une étape n'est acceptée que sur un Remplir ouvert et à la bonne étape (un Remplir fermé tout seul reprend si quelqu'un y travaille hors ligne) ; délais 1 h / 4 h comptés depuis la dernière activité ; inventaire « à compter » seulement si l'appli croit la machine à 0 ou si « Stock inconnu » (sélections en rouge) ; vue Machine : « Valider » toujours là, 2e appui si 0 ; chargement à 0 confirmé dès qu'il reste de la place ; Annuler / Retour défont par écarts (les ventes arrivées pendant le Remplir restent) ; fin du Remplir : « Enregistré sur le serveur » ou « Pas encore envoyé ». Copie complète : déjà dans Technique (bouton copie).
> - **v5.34.3 — « Remplir » sécurisé** : « Annuler » défait tout ce qui était validé ; un « Remplir » resté ouvert 1 h sans rien valider est annulé tout seul ; si l'appli croit la machine vide (ou < 10 %), plus de « Oui, c'est correct » (il faut taper les chiffres, ou confirmer « vraiment vide ») ; chargement à 0 sur machine vide = confirmation explicite ; alerte « Stock inconnu » si des ventes arrivent alors que l'appli croit la sélection vide. À faire : avertir quand un « Remplir » est déjà ouvert sur un autre appareil.
> - **Boîtiers 4G** : carte **1NCE** (choix par défaut). Tout passe en **UDP** : signal de vie (30 min), relevés et résultats de
>   « Lire maintenant » → 1NCE (Cloud Integrator) → fonction `ingest-udp` → fonction `ingest`. Repli en HTTPS seulement après 2 h
>   d'UDP muet ET si l'HTTPS marche. « Lire maintenant » est **instantané** : fonction `lire-1nce` (ordre « lire N » par l'API 1NCE) ;
>   le boîtier écoute en permanence et répond en quelques secondes. Une demande vit **35 min** partout (appli, `lire-1nce`, filet de
>   sécurité d'`ingest-udp` qui renvoie l'ordre au prochain message du boîtier) ; sans réponse après 1 min, le bouton devient 🔁.
> - **Technique** : Boîtiers 4G (liste, n° de carte SIM ✏️, détail), Machines, Câble et clé USB, Journal, Système, Flux brut,
>   **Consommation 4G** (chiffre exact de 1NCE, mis à jour par paliers : fin de connexion ou 100 Ko). Le programme du boîtier se télécharge dans la fenêtre de la clé (Ajouter un boîtier
>   ou 🔑) ; programme actuel : **v1.6.2** (`lilygo/`).
> - **Machine supprimée** : son historique passe sous un numéro fantôme, affiché « #n (supprimée) » ; une nouvelle machine qui reprend
>   le numéro démarre vide.
> - **Appli opérateur** : 5 onglets, le **Dashboard** en premier (page d'ouverture), puis À faire, Remplir, Alertes, Plus.
> - **Prix** (v5.33.1) : le prix gardé dans la machine (ligne `PA1`) est repris à la première lecture et à chaque changement ;
>   à 0 € (prix tenu par le système de paiement), le prix vraiment payé à la dernière vente ; une machine sans sélection reçoit
>   celles que la machine annonce. Voir la section v5.33.1.
> - **Essais** : relevé réel privé dans `tests/donnees/` puis `npm run tout` ; `BA_AUDIT=…` attend un **chemin** (`BA_AUDIT=1` fait
>   sauter `run.js` et `run4g.mjs`).
> - **Nouvelle version publiée** : un bandeau propose de recharger les pages restées ouvertes (PC, téléphone, appli opérateur).
> - L'ancienne v3.2 (`v3/`) a été retirée en v5.29 (toujours dans l'historique GitHub).

> **v5.6 — fonctions de la version test 4.8.9** (reprises dans le vrai logiciel, sur les vraies données) :
> - **Commander & prévisions** : un seul menu. Onglets *Préparer une commande* · *Vérifier l'état de stock* · *Prévision* (Calendrier · Profils par jour · **L'an dernier**). L'entrée « Prévisions & calendrier » du menu n'existe plus.
> - **L'an dernier** : *Période à venir (pour commander)* (dates libres, détail par type de pain, « Utiliser l'an dernier » avec ↩ Annuler, Excel) et *8 dernières semaines (comparaison)*. Depuis la commande : « Voir l'an dernier pour ces jours » puis « ← Retour à la commande ». La reprise de la v3 contient 400 jours de ventes : l'an dernier est complet à partir de ~420 jours d'historique.
> - **Dashboard → « À faire aujourd'hui »** (admin) : pains invalides, porte ouverte, machines hors ligne, alertes, machines vides, pains trop vieux, retours de la semaine dernière ; le lundi, le résumé de la semaine à télécharger.
> - **Statistiques** : onglets *Rentabilité* (nouveaux graphiques : courbe, barres, cumul), *Zéro retour* (objectif réglable, 5 % par défaut, ventes perdues, conseil par machine) et *Fiabilité de la prévision* ; bouton **Résumé de la semaine** (Excel, 3 feuilles).
> - **💾 Sauvegardes et retour en arrière** (en bas de l'onglet Prévision) : besoins par machine, historique des ventes, réglages et calendrier ; jamais le stock, les lots ni les missions. Les sauvegardes « dans le logiciel » restent dans le navigateur de CE PC (fichier .json pour les garder ailleurs).
> - **⇄ Déplacer du pain** entre deux sélections du même produit (Détails machine) : l'admin le fait ou le demande à l'opérateur (Missions → Fait). Noté dans l'Historique.
> - Retour à la v5.5 si besoin : version `c949574` sur GitHub (dernière v5.5, mode clair compris).

> **v5.11 — design de la version test 4.8.6** : thème nuit / clair (bouton soleil / lune en bas de la barre latérale, fichier `js/theme.js`), barre latérale à icônes, onglets en bas sur téléphone. Tout le style est dans `css/app.css`. Voir la section v5.11 plus bas et `DESIGN.md`.

# Broodautomate v5.6

Logiciel de suivi des distributeurs de pain FAS Power Lift.

- `index.html` : le logiciel **admin** (sur le PC).
- `operateur.html` : l'**appli opérateur** (sur le téléphone).
- `v3/` : l'ancienne version 3.2 — retirée en v5.29 (plus utilisée ; elle reste dans l'historique GitHub).

La version 5 reprend toutes les fonctions de la version test 4.8.1 : Dashboard, lots de pain datés (le plus ancien sort en premier), appli opérateur avec « Remplir » en 3 étapes, Commander, Prévisions et calendrier, Statistiques, Historique, Alertes, français, néerlandais et anglais. Elle est branchée sur les vraies machines.

## Première ouverture (une seule fois)

1. Ouvre le logiciel et connecte-toi avec ton compte habituel (le même que pour la v3).
2. L'écran « Une dernière étape dans Supabase » s'affiche avec 5 commandes, chacune avec un bouton « Copier ».
3. Dans Supabase : ton projet → **SQL Editor** → **New query**. L'éditeur n'accepte qu'une commande à la fois : colle une commande → **Run** → « Success » → commande suivante. Les mêmes commandes sont dans `supabase/ba_state.sql`.
4. Reviens dans Broodautomate et clique sur « Réessayer ».

Tes machines, produits et ventes de la v3 sont alors repris automatiquement. Les machines reçoivent les numéros #1, #2… dans l'ordre où elles ont été créées. Tu peux changer ces numéros dans l'onglet « Connexion RS232 », partie « Mes machines ». Le stock repris de la v3 forme un seul lot marqué « estimé ». Sa date est celle de la dernière livraison : corrige-la dans « Détails machine » si besoin.

## Ce qui n'a pas changé

- **La liaison RS232 EVA-DTS DDCMP** : `js/serial.js` est exactement le même fichier qu'en v3.2. Les réglages sont aussi les mêmes : 9600 bauds, liste 2, identifiant du PC 00000001, réglages gardés sur chaque PC. Le PC n'envoie jamais de commande d'écriture ou d'effacement à la machine.
- **Le catalogue des alertes** (`js/alertes.js`) et l'analyse des relevés (`js/evadts-parser.js`) sont identiques à la v3.2.
- **La connexion à Supabase** (`js/config.js`) et les tables de la v3 (machines, products, sales, events, audits).

## Ce qui change par rapport à la version test

- Plus de simulateur ni de boutons de test : seulement tes vraies machines.
- Le PC et le téléphone partagent les mêmes données, grâce à la table `ba_state` de Supabase. Le badge « ☁️ Synchronisé » en haut de l'écran le confirme.
- Sans réseau, l'appli continue de fonctionner : les modifications sont gardées sur l'appareil et envoyées au retour du réseau. Si deux appareils modifient en même temps, les deux modifications sont gardées.
- L'onglet « Connexion RS232 » reprend celui de la v3.2 : câble, lecture, lecture automatique, journal. Il ajoute « Mes machines » (ajouter, renuméroter ou supprimer une machine) et l'import d'un relevé depuis une clé USB.
- **À chaque relevé** :
  - les ventes sont retirées des lots les plus anciens ;
  - la porte, la température, les coupures de courant et les erreurs de la machine apparaissent dans les Alertes, avec un titre et une explication ;
  - au premier relevé d'une machine, son journal d'erreurs est repris comme historique dans les alertes « Résolues ».
- Une machine est « En ligne » si elle a envoyé des données il y a moins de 45 minutes.

## Boîtiers 4G (v5.1, « Lire maintenant » en v5.2, « Lire toutes les machines » en v5.3)

> Historique des premières versions (HTTPS, carte Digi). Pour le fonctionnement actuel (1NCE, UDP), voir « État actuel » en haut.

Un boîtier LILYGO T-A7670E + module MAX3232, branché sur la prise RS232 de la machine, la lit tout seul (liste 2, comme le câble) et envoie les relevés par la 4G. Ils sont traités exactement comme un relevé par câble (ventes, stock, alertes), sur le PC comme sur le téléphone, sans jamais compter une vente deux fois.

- Programme du boîtier v1.1 : lecture **chaque heure** ; ce que la machine envoie d'elle-même (télémétrie = 1 : vente, porte…) part **tout de suite**, puis le boîtier relit la machine pour mettre les ventes à jour ; bouton **« 📡 Lire maintenant »** (onglet « Connexion RS232 » → « Boîtiers 4G », et page « Détails » de la machine) : le boîtier voit la demande en 2 minutes au plus.
- Bouton **« 📡 Lire toutes les machines »** (v5.3) : en haut de « Commander / Extraction », sur le Dashboard et dans « Boîtiers 4G ». Un clic → chaque boîtier lit sa machine (2 à 3 minutes) → le stock de toute la flotte est à jour avant de préparer la commande. La carte montre l'avancement, puis les machines lues et celles qui ne l'ont pas été (pas de boîtier, boîtier hors ligne, ancien programme, pas de réponse), avec l'heure de leur dernière lecture. Si une commande a été calculée avant la lecture, la carte demande de cliquer de nouveau sur « Calculer la commande ». Aucune nouvelle commande SQL : il suffit des commandes 10 à 17.
- Mise en place : onglet « Connexion RS232 » → « 📡 Boîtiers 4G » (commandes SQL une par une — 1 à 9 pour les boîtiers, 10 à 17 pour « Lire maintenant » —, fonction « ingest », ajout d'un boîtier et de sa clé secrète).
- Programme du boîtier et mode d'emploi pas à pas : dossier `lilygo/` (`lilygo/LISEZMOI.md`, `lilygo/broodautomate_lilygo.zip`).
- « En ligne » : le boîtier passe chez Supabase toutes les 2 minutes (demandes de lecture) et envoie son état toutes les 30 minutes. Alertes : « Boîtier 4G muet », « Boîtier 4G : lecture de la machine impossible ».
- La liaison du boîtier est une copie fidèle de `js/serial.js` (mêmes trames, même liste de sécurité) : il ne fait que lire.

## Menu et IA (v5.4)

- **Menu en barre latérale flottante** (admin, `index.html`) : repliée sur les icônes, elle s'ouvre par-dessus la page quand la souris passe dessus (ou au clavier avec Tab). Le bouton ☰ la garde ouverte (le contenu se décale) ; ce choix est gardé sur l'appareil. Téléphone : un bouton rond ☰ en bas à gauche ouvre le menu. L'appli opérateur garde son menu du haut. Palette « Ocean Depths » (marine, turquoise, écume) sur le fond ardoise.
- **🤖 Copier pour l'IA** (page « Commander / Extraction ») : un clic copie un résumé en français (règles de la tournée, stock par machine et par type de pain, ventes par jour de semaine, jours fériés des 14 prochains jours, alertes actives, calcul du logiciel s'il existe) à coller dans Claude ou ChatGPT en version gratuite. Rien n'est envoyé tout seul, aucune clé, aucun coût ; l'IA conseille, tu décides.

## Fichiers

| Fichier | Rôle |
|---|---|
| `js/config.js` | réglages (Supabase, RS232, valeurs par défaut) |
| `js/serial.js` | liaison RS232 EVA-DTS DDCMP (v3.2, inchangé) |
| `js/evadts-parser.js`, `js/alertes.js` | lecture des relevés et catalogue des alertes (v3.2, inchangés) |
| `js/db.js` | connexion Supabase (v3.2) |
| `js/store.js`, `js/forecast.js`, `js/actions.js` | lots, commande, prévisions et modifications (version test, inchangés) |
| `js/store-reel.js` | données partagées dans Supabase (remplace le stockage de la version test) |
| `js/reel.js` | ce qu'un relevé change (ventes, alertes) et l'heure réelle (remplace le simulateur) |
| `js/rs232.js` | câble RS232, clé USB, test EVA-DTS et « Mes machines » (dans la page Technique) |
| `js/technique.js`, `js/i18n-v512.js` | page Technique : boîtiers en détail, machines, câble, journal des envois, système |
| `js/boot.js` | connexion au compte, chargement, écran d'installation |
| `js/ui.js`, `js/admin.js`, `js/admin-forecast.js`, `js/operateur.js`, `js/history.js`, `js/excel.js` | écrans |
| `css/app.css`, `js/theme.js`, `DESIGN.md` | design (thèmes nuit / clair, barre latérale, icônes) |
| `js/i18n.js`, `js/i18n-forecast.js`, `js/i18n-reel.js` | textes en français, néerlandais et anglais |
| `js/boitiers.js`, `js/i18n-4g.js` | boîtiers 4G : relevés reçus par la 4G, état des boîtiers, ajout d'un boîtier |
| `supabase/ba_state.sql` | commandes à passer une fois dans Supabase (données partagées) |
| `supabase/4g-boitiers.sql`, `supabase/functions/ingest/index.ts` | boîtiers 4G : 9 commandes SQL et fonction « ingest » |
| `supabase/v5360.sql`, `supabase/functions/ingest/{ventes.ts,fenetre.js,evadts-parser.js}` | v5.36.0 : choix des notifications par appareil, stock côté serveur, alertes de vente et de rupture (fonction « ingest » en 4 fichiers) |
| `supabase/v5362.sql` | v5.36.2 (facultatif) : attente de 15 s pour la tâche « veille », deux règles de lecture écrites comme le conseille Supabase |
| `tests/parcours.mjs` | parcours complet de l'appli (toutes les pages, 3 langues, téléphone / ordinateur, clair / sombre) : `npm run parcours` |
| `lilygo/` | programme du boîtier 4G (LILYGO) et son mode d'emploi |

## Rappels de sécurité

- Seule la clé « publishable » de Supabase peut être dans le code. Ne jamais y mettre la clé « secret » ni « service_role ».
- Sur la machine, ne jamais utiliser « Erase Interim Data » ni « Immediate Erasing » : ils effacent les compteurs.

## v5.34.2 — La porte suit le capteur de la machine

Règle voulue par Amor : **le capteur de la machine fait foi**. Si le relevé (ou la fonction `ba_portes` côté Supabase) dit « porte fermée »,
la machine est « porte fermée » dans l'appli, même si un « Remplir » a été commencé et oublié (avant : la porte restait « ouverte » jusqu'à
la clôture automatique du « Remplir », 4 h). Le « Remplir » lui-même reste ouvert ; seules la porte et l'alerte « Porte ouverte » suivent le capteur.
Si le capteur dit « ouverte », la porte est de nouveau ouverte. Fichier : `js/reel.js` (`doorState`, `portesPlan`). Essai : `tests/v5342.mjs`.
Cas réel qui l'a montré : machine n° 4, « Remplir » ouvert depuis 16h01, porte fermée depuis 15h03 d'après la machine (21/11/2026).

## v5.34.1 — Appli opérateur sur l'écran d'accueil (iPhone / Android)

La page `operateur.html` s'installe comme une appli : icône Broodautomate (le même pain doré que l'appli Android, dans `icons/`),
ouverture en plein écran sans la barre du navigateur, nom court « Brood ». Fichiers : `manifest-operateur.webmanifest`,
`icons/apple-touch-icon.png` (180), `icons/icon-192.png`, `icons/icon-512.png`, balises dans `operateur.html`. La page admin n'est pas touchée.
- **iPhone** (Safari obligatoire) : ouvrir `…/operateur.html`, se connecter, bouton Partager, « Sur l'écran d'accueil », Ajouter.
  Une icône déjà ajoutée avant cette version garde l'ancien aspect : la supprimer et la refaire.
- Rien ne change dans le fonctionnement ni dans les données. Essai : `tests/v5341.mjs` (statique).

## v5.33.1 — Prix et sélections repris de la machine

Chaque relevé (câble, clé USB ou boîtier 4G) contient, pour chaque sélection, son numéro et le **prix gardé dans la machine**
(ligne `PA1*sélection*prix en centimes`). Le logiciel le lisait mais le jetait : la plateforme gardait le prix réglé à la main.
Vérifié sur de vrais relevés : prix changé dans la machine → `PA1*11*0` devient `PA1*11*10` (0,10 €) ; FAS 480 : `PA1*1*270`.
- **Prix de la machine > 0 €** : repris à la première lecture de la sélection et à chaque changement, même sans vente.
  Historique : « Prix changé », par « Distributeur », « prix réglé dans la machine » ; un changement après la première lecture
  est aussi gardé dans les Alertes (« Prix modifié — sélection N », déjà réglée).
- **Prix de la machine = 0 €** (Power Lift payées par carte : le prix est tenu par le système de paiement) : la plateforme garde son
  prix, et prend le **prix vraiment payé** quand une seule vente a eu lieu sur la sélection depuis le relevé d'avant
  (« prix payé à la dernière vente » ; plusieurs ventes d'un coup : la moyenne n'est pas prise). Le chiffre d'affaires, lui, a
  toujours été calculé sur l'argent encaissé.
- Un relevé plus ancien (clé USB importée plus tard) ne remplace pas un prix plus récent, ni un prix changé à la main après lui ;
  un prix changé à la main reste jusqu'au prochain changement de prix dans la machine.
- **Première connexion d'une machine sans sélection** : ses sélections sont créées d'après le relevé (celles qui ont déjà vendu,
  sinon toutes), avec le type de pain et la capacité les plus courants pour ce numéro dans les autres machines ; alerte
  « N sélections ajoutées d'après la machine » à vérifier dans Détails machine. Leur stock reste à 0 jusqu'au premier « Remplir ».
- Rien ne change sur la machine ni dans le programme du boîtier (il envoyait déjà ces lignes). Essai : `tests/v5331.mjs`.

## v5.34.0 (« design test », branche `design-test`) — Design plus pro et plus lisible

**Validé par Amor le 21/11/2026 et publié** ; `main` (le vrai site) n'est pas touchée.
Détails : `DESIGN.md`, section v5.34. Rien ne change dans la façon de travailler ni dans les données.
- Couche de design `css/design-v534.css` posée par-dessus `css/app.css`, police *Atkinson Hyperlegible Next* (`fonts/`, OFL),
  icônes au même trait à la place des emojis (`js/icons.js`), textes `js/i18n-v534.js`.
- Les 8 points de l'audit du 16/11 : icônes, « À faire aujourd'hui » (urgent d'abord, le reste replié sur téléphone), titre plus répété
  sur téléphone, barre d'outils du Dashboard groupée, explications des Paramètres derrière « i », plus de case orpheline dans Détails,
  bouton « Remplir » partout chez l'opérateur, barre du bas pleine, plus de halo ni de bande de couleur épaisse.
- **Revenir en arrière** : retirer les lignes `design-v534.css`, `icons.js` et `i18n-v534.js` des deux pages (ou ne pas fusionner la branche).
- Essais : `v511.mjs` adapté (couleurs des thèmes, étiquettes en phrase) ; toute la chaîne `npm run tout` passe. Version laissée à 5.33.0
  sur la branche : elle passera à 5.34.0 le jour de la publication (avec la chaîne d'essais complète).

## v5.33.0 — Heure de récupération du pain (Paramètres)

« Remplir » proposait toujours la date « 6 h du matin » pour le pain chargé (avant 6 h : la veille à 6 h). Avec la tournée de nuit
(pain récupéré chez le boulanger vers 19 h, chargé la nuit), le pain neuf affichait déjà « 22 h » juste après le chargement et passait
« à retirer » trop tôt. Nouveau réglage **Paramètres › Pain › Heure de récupération du pain** (19 h par défaut) : la date proposée est
la dernière fois qu'il était cette heure-là (à 3 h du matin : la veille à 19 h ; à 20 h 30 : le jour même à 19 h). L'opérateur peut
toujours changer la date dans « Remplir ». La commande (prévision jusqu'au passage suivant) utilise la même heure. Mettre 6 pour
revenir à l'ancien calcul. Essai : `tests/v540.mjs`.

## v5.32.3 — Audit complet (admin + opérateur) et corrections

Audit de toute l'appli : un robot (`tests/v537.mjs` + `tests/audit-page.js`) ouvre chaque onglet admin et opérateur en FR / NL / EN,
sur téléphone et sur PC, clique sur chaque bouton, liste et case (puis sur chaque bouton de la fenêtre ouverte, avec des valeurs
bizarres dans les cases) et relève erreurs JavaScript, textes cassés (undefined, NaN, {variable}), clés de traduction manquantes,
pages qui débordent et données impossibles. `tests/v538.mjs` enchaîne des milliers d'actions au hasard (Remplir complet ou interrompu,
retours en arrière, retraits, déplacements, sélections…) et vérifie après chacune que le stock a bougé exactement comme prévu.
Corrigé (essai : `tests/v539.mjs`) :
- **Une modification refusée ne change plus rien** : sélection (numéro / type / capacité), fenêtre du tiroir (type ou capacité
  enregistrés même quand le prix était refusé), calendrier (effet changé puis dates refusées).
- **« Remplir »** : une valeur qui n'est pas un nombre (inventaire, retrait, chargement) ne met plus « NaN » dans le stock ;
  l'heure de l'inventaire est gardée (`invAt`) : un relevé 4G pris après le début de « Remplir » mais avant la fin du comptage,
  et traité ensuite, ne retire plus les ventes une deuxième fois (avant : stock trop bas d'autant de ventes).
- **Téléphone** : Technique › Système ne dépasse plus de l'écran (bouton long qui ne passait pas à la ligne).
Essais du « Remplir » poussé dans ses coins : `tests/v535.mjs` (tiroirs de 3 à 6, retours, double appui, annuler) et
`tests/v536.mjs` (18 tiroirs de 3, tous vides).

## v5.32.2 — Technique › Affichage : un exemple dessiné pour chaque choix

Chaque choix (Cartes / Liste, Machine / Classique, Languette / Bloc / Coin) est une petite tuile avec son exemple dessiné ; la tuile choisie est entourée. Les boutons du Dashboard restent. Essai : `tests/v534.mjs`.

## v5.32.1 — « Bloc » par défaut + onglet Technique › Affichage

Le style « Bloc » (numéro à gauche dans le même rectangle) devient le choix par défaut. Nouvel onglet **Technique › Affichage** : cartes / liste, Machine / Classique et style du numéro (Languette, Bloc, Coin) au même endroit ; les boutons du Dashboard restent. Essai : `tests/v534.mjs`.

## v5.32.0 — Dashboard : choix du style du numéro « Sel »

Un petit menu « Languette / Bloc / Coin » dans la barre du Dashboard (cartes, mode Machine) change l'affichage du numéro de sélection sur les cases : languette colorée sous la case, un seul rectangle (numéro à gauche), ou petit numéro dans le coin. Le choix est gardé sur l'appareil (languette par défaut). Essai : `tests/v534.mjs`.

## v5.31.3 — Dashboard : « Sel : n » au-dessus de chaque case

Sur les cartes machine du Dashboard, le numéro du tiroir est écrit « Sel : 11 » au-dessus de la case ; la case ne montre plus que le nombre de pains (0/3).

## v5.31.2 — Plein écran téléphone : pains plus grands

Sur téléphone, les pains d'un tiroir sont plus hauts (jusqu'à 96 px) : on garde l'âge en heures sous les pains et on enlève la date pour leur laisser la place.

## v5.31.1 — Plein écran : la fenêtre d'un tiroir garde ses grands pains

Ouverte par-dessus le plein écran, la fenêtre d'un tiroir avait des pains écrasés (règles du plein écran appliquées par erreur). Corrigé ; essai ajouté dans `tests/v532.mjs`.

## v5.31.0 — Machine en plein écran (reprise du travail « design-test »)

Bouton ⛶ « Plein écran » dans la vue de la machine (admin et opérateur) et sur chaque carte/ligne du Dashboard ; la machine est dessinée comme la vraie (cadre argent, vitre, étagères, écran bleu, clavier). Sur téléphone elle remplit l'écran. Essais : `tests/v532.mjs`, `tests/v533.mjs`.

## v5.30.1 — Tiroirs de 4 à 6 pains : 3 par ligne, le reste en dessous

Dans la fenêtre « Sélection », à partir de 4 pains le tiroir se dessine sur deux lignes (3 puis le reste). Au-delà de 6 : barre et puces comme avant. Essai : `tests/v531.mjs`.

## v5.30.0 — Alertes : filtre par machine, « Supprimer » avec Corbeille de 30 jours ; badge RS232 caché

- **Alertes → filtre par machine** : un menu « Toutes les machines / #1 / #2 … » à côté du filtre par catégorie ; les compteurs des onglets
  (Actives, Résolues, Archivées, Toutes, Corbeille) suivent la machine choisie. Les numéros de machines supprimées y sont aussi.
- **Supprimer une alerte** (admin) : bouton « 🗑 Supprimer » sur chaque alerte, et « Supprimer ces N alertes » pour toutes celles affichées.
  Une confirmation est toujours demandée (elle prévient si une alerte est encore active). L'alerte disparaît partout (elle est aussi marquée
  « archivée » : `deleted` = date de suppression) et va dans l'onglet **🗑 Corbeille**.
- **Corbeille** : une alerte y reste **30 jours** (le nombre de jours restants est affiché). Dedans : « ↩️ Restaurer » (elle revient comme avant),
  « ❌ Effacer pour de bon » (confirmation) et « Vider la corbeille ». Passé 30 jours, elle est **effacée pour de bon** automatiquement
  (`BA.Actions.purgeTrash`, à l'ouverture de l'appli puis toutes les 6 h). Les alertes supprimées ne comptent plus dans « Technique » ni dans les
  statistiques d'alertes. L'opérateur ne voit ni la Corbeille ni les boutons de suppression.
- **Badge « RS232 : déconnecté »** : caché tant que le câble n'est pas branché (il réapparaît « connecté », ou en erreur). Le câble sert peu.
- Textes : `js/i18n-v530.js` (FR / NL / EN). Essais : `tests/v530.mjs` (31 vérifications).

## v5.29.2 — le badge « Hors ligne » ne reste plus affiché quand le réseau est revenu

- **Bug** : si la page (surtout sur téléphone, en veille la nuit) perdait le réseau quelques secondes pendant sa vérification
  d'une minute, le badge passait à « Hors ligne : modifications gardées sur cet appareil » et **restait rouge** même une fois le réseau
  revenu, tant qu'aucun autre appareil n'écrivait dans la base. Les données n'étaient pas touchées : seul le badge mentait.
- **Correction** (`js/store-reel.js`, fonction `pull`) : dès que la base répond, le badge repasse à « Sauvegardé » (ou l'envoi des
  modifications en attente reprend). Un message est aussi écrit dans la console quand la lecture de la base échoue.
- Essai ajouté (`tests/v529.mjs`, partie 5) : réseau coupé → « Hors ligne » ; réseau revenu → « Sauvegardé ». Sans le correctif, l'essai échoue.

## v5.29.1 — appli opérateur : le Dashboard en premier ; consommation 1NCE expliquée

- **Appli opérateur (Android et navigateur)** : le **Dashboard** est le premier onglet, et l'appli s'ouvre dessus
  (puis À faire, Remplir, Alertes, Plus). Pour revenir à l'ancien ordre : dans `js/operateur.js`, remettre la ligne `todo` avant `dashboard`.
- **Consommation 4G** : 1NCE ne compte la consommation qu'**à la fermeture de la connexion** du boîtier, ou **dès 100 Ko utilisés**
  (documentation 1NCE, « Usage Records »). Le boîtier reste connecté en permanence (pour « Lire maintenant ») et utilise quelques Ko
  par heure : le chiffre peut rester pareil des heures, puis monter d'un coup. La note de l'onglet l'explique ; l'heure de la lecture
  chez 1NCE est affichée à côté de « Actualiser » ; en cas d'erreur, la vraie raison s'affiche (avant : « Edge Function returned a
  non-2xx status code »).

## v5.29 — vérification complète du 14/11/2026 : corrections

- **Historique des machines** : une machine supprimée laissait ses alertes, ventes et interventions sous son numéro ; la machine
  suivante qui prenait ce numéro en héritait. Désormais l'historique part sous un numéro fantôme (« #n (supprimée) ») ; une
  réparation automatique au chargement détache aussi l'ancien historique resté attaché (ex. machine #2).
- **« Lire maintenant » (1NCE)** : même durée de vie de 35 min partout ; 🔁 après 1 min ; textes justes (« écoute permanente »,
  réponse en quelques secondes) ; plus d'estimation de data fausse (le vrai chiffre est dans « Consommation 4G »).
- **Ajouter un boîtier** : carte 1NCE par défaut.
- **Bandeau « nouvelle version »** (`js/maj.js`) : une page restée ouverte avec un ancien programme le signale.
- **Message du boîtier** : coupé proprement à la fin d'une phrase (avant : « …la v ») ; l'explication est ajoutée par l'appli.
- **Boîtier v1.6.2** : numéros d'envoi UDP tirés au hasard au démarrage, plus de « RECU » en tout-UDP, message d'état court.
- **Nettoyage** : 64 textes de traduction inutilisés retirés, dossier `v3/` retiré, documents mis à jour.
- **Sécurité « Preuve de livraison »** (même projet Supabase) : verrou après 5 mots de passe faux (`supabase/preuve-livraison-securite.sql`, appliqué).

## v5.7 — design opérateur
- Téléphone : menu en bas de l'écran (icônes, nom de la page active), grands boutons, assistant « Remplir » au nouveau style.
- Ordinateur : menu en pastilles. Bouton jour / nuit déjà présent dans l'en-tête.
- Un tableau trop large ne peut plus faire sortir le menu du bas de l'écran.
- Point de retour : v5.6.0 = commit ee27dc4.

## v5.8 — appli Android opérateur + compte opérateur séparé
- **Compte opérateur** : un compte Supabase avec le rôle « operator » (voir `supabase/operateur-compte.sql`, une commande à la fois). Le logiciel admin le refuse ; côté Supabase il n'a plus accès aux tables des boîtiers 4G (devices, device_reports, ba_demandes) et ne peut rien effacer dans ba_state. Ton compte admin ne change pas.
- **Limite connue** : le stock, les missions ET les chiffres de vente sont dans les mêmes données partagées (ba_state). Un opérateur très technique pourrait donc encore lire les chiffres d'affaires avec l'API Supabase. Pour le bloquer vraiment : séparer les ventes dans une table réservée à l'admin (chantier à part).
- **Appli Android** (`android-app/`, fabriquée par GitHub : onglet Actions « Appli Android operateur » → fichier dans Releases « Appli Android Opérateur »). Elle n'ouvre que la page opérateur, sans lien vers l'admin ; `index.html` y renvoie vers l'opérateur. Mise à jour du site = mise à jour de l'appli, sans réinstaller.

## v5.9 — notifications (page admin + appli Android) et copie automatique chaque nuit
- **Cloche 🔔** dans l'en-tête des comptes admin (PC, téléphone, appli Android) : pannes, coupures de courant, froid, produit épuisé, porte restée ouverte 15 min, boîtier muet depuis 2 h, boîtier de nouveau en ligne. Sur l'ordinateur, bouton « Recevoir aussi les notifications sur cet ordinateur » (notifications du navigateur quand la page est ouverte).
- **Appli Android** : vraies notifications du téléphone, même appli fermée (Firebase, gratuit). Les comptes « operator » ne reçoivent rien.
- **Côté Supabase, même sans écran ouvert** : la fonction `ingest` repère les NOUVEAUX événements de chaque relevé (le vieux journal de la machine, au premier relevé, est seulement noté comme vu) et une tâche toutes les 15 min (`ba-veille`) surveille les boîtiers muets et les portes.
- **Copie de toutes les données chaque nuit** (`ba-copie-nuit`, 14 nuits gardées) dans la table `ba_state_backup`. Restaurer : seulement avec Claude (commande en bas du fichier SQL).
- Mise en place : `supabase/notifications-sauvegarde.sql` (22 commandes, une à la fois), puis remplacer le code de la fonction `ingest` par `supabase/functions/ingest/index.ts` (Deploy, « Verify JWT » toujours désactivé). Pour l'appli : projet Firebase (application Android `be.broodautomate.operateur`), secret GitHub `GOOGLE_SERVICES_JSON` (fichier google-services.json) et secret Supabase `FCM_SERVICE_ACCOUNT` (clé du compte de service), puis relancer « Appli Android operateur » dans Actions.
- Les codes à ne jamais notifier sont en haut de la fonction (`SANS_NOTIF`) : à compléter après l'essai si la machine envoie des événements inutiles.
- **Tests** : maintenant dans `tests/` (voir `tests/README.md`). Le relevé d'une vraie machine n'est pas dans le dépôt.
- Point de retour : v5.8.0 = commit 7acd1e2.

## v5.10 — appli opérateur simplifiée et « Lire maintenant » réglable à distance
- **Appli opérateur (téléphone et appli Android)** : 4 onglets seulement — **À faire** (missions de l'admin et machines urgentes), **Remplir** (une grande carte par machine, recherche), **Alertes**, **Plus** (Détails, Sélections et stock, Historique, Liaison, langue, jour / nuit, déconnexion). En-tête sur une seule ligne. Sur téléphone : tableaux affichés en cartes, boutons − / + dans l'assistant « Remplir », longues explications repliées derrière « ℹ️ Aide ». Les anciennes pages restent accessibles (liens, « Plus »).
- **« Lire maintenant » réglable à distance** : admin → Connexion RS232 → Boîtiers 4G → 15 min, 30 min ou 1 h. Le réglage part par Internet (fonction `ba_boitier`, commande SQL n° 23 de `supabase/notifications-sauvegarde.sql`) ; il faut le programme du boîtier **v1.2** (voir `lilygo/LISEZMOI.md`). La liste des boîtiers montre le délai que chaque boîtier a vraiment reçu.
- Tests : `tests/sql/supabase.test.mjs` essaie les commandes SQL dans une vraie base PostgreSQL en mémoire (PGlite).
- Point de retour : v5.9.0 = commit cb44fae.

## v5.11 — design de la version test 4.8.6, machine « en ligne » seulement si elle est lue, alertes rangées
- **Nouveau design** (repris tel quel de la version test 4.8.6 « design v5 », choisi par Amor) : barre latérale réduite aux icônes qui s'ouvre au survol (cliquer sur le logo 🍞 la garde ouverte), en bas de la barre : appli opérateur, langue, bouton soleil / lune, déconnexion. Thème **nuit** (ardoise) et thème **clair** (crème, lisible au soleil) avec de vraies couleurs : l'ancien « mode clair » qui inversait l'écran est supprimé. Sans choix, le thème suit celui de l'ordinateur ou du téléphone. Sur téléphone : bouton ☰ (tiroir) et onglets en bas (admin : Dashboard, Détails, Produits, Alertes, Menu ; opérateur : ses 4 onglets). Icônes au même trait partout. Tout le style est dans `css/app.css` (variables en haut) ; `css/design.css` et `css/reel.css` n'existent plus. Règles du design : `DESIGN.md`.
- **« En ligne » = la machine est vraiment lue** : un boîtier 4G qui répond mais n'est pas branché sur la machine (mode essai, câble absent, machine qui ne répond pas) ne la met plus « en ligne ». La carte dit « boîtier en mode essai (pas branché sur la machine) » ou « boîtier en ligne, machine pas lue ». Le badge « Synchronisé » s'appelle maintenant « Sauvegardé » : il parle des données dans Supabase, pas des machines.
- **Détails machine → alertes** : les alertes en cours une par une ; les alertes résolues identiques regroupées (« Porte ouverte ×7, la dernière le … », détail à déplier) ; boutons **📦 Archiver** (une alerte, un groupe, ou toutes les résolues d'un coup) et « Voir les archivées ». Les archivées restent dans Alertes → « Archivées ».
- **Profils par jour → clic sur un chiffre** : la fenêtre « #1 … — lundi » par type de pain marche aussi pour une machine **sans historique de ventes** : on écrit directement le nombre de pains de chaque sorte ; la « journée normale » devient la moyenne des jours réglés à la main, jusqu'à ce que l'historique prenne le relais.
- **Connexion RS232** : la page est rangée en 4 onglets — **Câble** (choisir la machine, Connecter, Lire maintenant ; réglages et journal repliés), **Boîtiers 4G**, **Mes machines**, **Outils** (clé USB, test EVA-DTS).
- Point de retour : v5.10.0 = commit 7cffeec.

## v5.11.1 — l'opérateur change aussi le prix d'une sélection
- **Appli opérateur → Plus → Sélections et stock** : la colonne **Prix** se change directement (écrire le nouveau prix, il est enregistré en quittant la case). Le prix est aussi demandé quand on ajoute une sélection. Ajouter et supprimer une sélection existaient déjà (en bas de la page) ; ils sont maintenant plus visibles : bouton **« ➕ Ajouter une sélection »** en haut de la page, boutons **« ⇄ Déplacer »** et **« 🗑 Supprimer »** écrits en entier sur chaque ligne.
- Chaque changement de prix (opérateur ou admin) est noté dans l'**Historique** : « 💶 Prix changé — 2,50 € → 2,80 € », avec qui l'a fait et quand (filtre « Autres (dates, encore bon, sélections, prix) »).
- Le prix d'ici ne change pas la machine : son prix de vente se règle toujours sur la machine elle-même. Le montant des ventes vient du relevé de la machine ; le prix d'ici ne sert que si le relevé ne donne pas le montant d'une sélection.
- Correction : chez l'opérateur, le message « ✅ enregistré » (prix, capacité, sélection ajoutée…) n'apparaissait jamais dans les pages ouvertes depuis « Plus ». Il apparaît maintenant.
- Point de retour : v5.11.0 = commit 0fee273.

## v5.13 — porte en direct, total cumulé, carte / espèces, consommation

- **Porte ouverte en direct** : l'appli demande la fonction `ba_portes` toutes les 15 s (écran visible) ; la porte apparaît sur tous les appareils en ~15 s, avec « depuis X min » sur la machine et les n° des machines ouvertes sur la carte « Portes ouvertes ». Sans la commande SQL `supabase/v513.sql`, rien ne change.
- **Total depuis la mise en service** et **carte / espèces** (Détails machine) : lus dans le relevé (`VA1` = total, `DA2` = carte ; espèces = total − carte). Le détail du jour carte / espèces apparaît à partir du 2e relevé.
- **Technique → Système → Consommation** : ce que l'appareil télécharge ce mois (plafond 5 Go/mois pour tous), taille de la base (500 Mo), data de chaque boîtier par mois (`ba_conso`), copie des données (fichier à garder dans Google Drive) et effacement des relevés bruts de plus de 30 jours.
- **Notification immédiate de porte** (réglage dans Technique → Boîtiers 4G, éteint par défaut) : fonction `ingest` mise à jour.
- Tests : `tests/v513.mjs`, `tests/ingest/flux.test.mts`.

## v5.12 — page « Technique » (diagnostic et installation)
- **Nouvelle page « Technique »** (admin seulement, dans le menu juste après « Connexion RS232 »), en 5 onglets :
  - **📡 Boîtiers 4G** : la liste des boîtiers, puis le **détail de chacun** (programme, mode, allumé depuis, dernier contact, signal et réseau, machine et température, dernière lecture réussie, lectures, rythme, message, porte) et les **données 4G estimées** (depuis le démarrage du boîtier, et par mois au même rythme). Ensuite : réglage « Lire maintenant », « Lire toutes les machines », ajouter un boîtier. L'installation (commandes SQL, fonction « ingest », programme) est repliée en bas. *(v5.28.2 : bloc d'installation retiré ; v5.29 : estimation de data remplacée par l'onglet Consommation 4G pour les cartes 1NCE.)*
  - **🏭 Machines** : ajouter, renuméroter, supprimer une machine (avant : « Mes machines »). Nouveau : le **n° de plaque** se corrige. Il sert à vérifier qu'un boîtier lit bien cette machine : s'il est faux (par exemple le n° générique FAS000000001), chaque relevé du boîtier est refusé (« relevé d'une autre machine »). L'identifiant interne de la machine ne change pas.
  - **🔌 Câble et clé USB** : le câble entre le PC et une machine, les relevés reçus, le journal du câble ; l'import d'une clé USB ; le test d'un texte EVA-DTS (replié).
  - **📜 Journal** : les 30 derniers envois des boîtiers (heure à la seconde, origine « envoyé par la machine » ou « lu par le boîtier », contenu décodé, taille, traité ou pas) ; « 🔍 Voir » montre tout l'envoi décodé (n° lu, horloge, ventes, températures, événements, coupures) puis le texte reçu, à copier. Aussi : les alertes de communication et les demandes « Lire maintenant ».
  - **🖥 Système** : version, langue et thème, câble possible ou non dans ce navigateur, connexion et sauvegarde, taille et version des données, copies de nuit, dernière notification, état des boîtiers. Lecture seule.
- **« Connexion RS232 »** ne montre plus que les boîtiers : combien, lesquels, en ligne ou hors ligne, et si la machine est vraiment lue (✅ lue, 🧪 mode essai, ⚠️ pas lue). Un bouton ouvre la page Technique.
- Téléphone : les onglets passent à la ligne, les tableaux deviennent des cartes.
- Données 4G : c'est une **estimation** (5 à 9 Ko par échange avec Supabase, d'après le nombre d'envois que le boîtier compte lui-même). La vraie consommation se lit sur l'appli de la carte SIM.
- Point de retour : v5.11.1 = commit 886f3a0.


## v5.21 — carte SIM du boîtier (Digi / 1NCE) et programme complet à télécharger

- Technique → 📡 Boîtiers 4G → **Ajouter un boîtier** : nouveau choix **Carte SIM** (Digi par défaut à l'époque ; depuis la v5.29 : 1NCE par défaut).
- La fenêtre de la clé (aussi après 🔑 « Nouvelle clé ») propose **⬇️ Télécharger le programme complet (.zip)** : le programme
  du boîtier v1.5 avec `config.h` déjà rempli (MODE 0, clé de CE boîtier, APN de la carte, écoute UDP pour 1NCE). La clé ne
  quitte pas le navigateur : le .zip est fabriqué sur l'ordinateur (`js/zip.js`, `js/programme.js`). La ligne DEVICE_KEY à
  copier reste là (ancienne méthode).
- Boîtier v1.5 (`lilygo/`) : avec 1NCE, il écoute le port UDP 3000 ; `lire` envoyé par le Device Controller de 1NCE = lecture
  et envoi tout de suite. Avec Digi, rien ne change. Mode d'emploi et essai pas à pas : `lilygo/LISEZMOI.md`.
- Aucun changement de base de données ni de fonction Supabase. Tests : `tests/v521.mjs`, `lilygo/essais/sim/essai_udp.sh`.

## v5.20 — conseil IA sous la commande

- Après la préparation de la commande (et dans l'onglet Stock), la carte « Demander conseil à une IA » a trois boutons : **Claude**, **ChatGPT**, **Copier pour l'IA**. Un clic copie le résumé et ouvre le site ; il reste à coller (Ctrl+V) et envoyer.
- Le résumé contient le stock, le stock estimé, la quantité à commander, les commandes passées, le calcul du logiciel et 8 semaines de ventes (flotte, par type de pain, par machine) ; réglages manuels si l'historique est court. L'IA conseille, rien n'est commandé. Aucune adresse ni secret n'est copié.
- Test : `tests/v520.mjs`. Aucun changement de base de données ni de fonction.

## v5.19 — remplissage spontané à 0, vérification complète
- **Remplir (appli opérateur)** : remplissage **sans commande** (aucune mission de l'admin) → **0 pain par défaut** sur chaque sélection, l'opérateur saisit ce qu'il met (message « Remplissage sans commande : tout est à 0 »). Remplissage d'une **mission** (commande envoyée par l'admin) → les quantités de la commande sont déjà écrites (« conseillé »), modifiables.
- Le **« Total à charger »** suit la saisie (boutons − / + ou clavier) ; avant, il restait à 0 jusqu'à la validation.
- Téléphone : « Date de livraison (toutes les lignes) » sur une ligne, la date en dessous.
- **À faire (opérateur)** : une machine **hors ligne** (pas de boîtier, ou boîtier muet) reste « à visiter » si le stock noté le demande (pains trop vieux à retirer, sélection vide…), avec « Hors ligne » et la raison sur sa carte. Avant, elle disparaissait et la page disait « Rien d'urgent ».
- **Annuler** (Remplir) : la confirmation ne redessine plus la fenêtre (les chiffres tapés restent) et le délai d'un « Remplir » précédent ne désarme plus le suivant.
- Les deux pages chargent les mêmes fichiers de textes ; chaque fichier js / css est demandé avec `?v=5.19.0` : après une publication, un simple rechargement de la page prend tous les nouveaux fichiers (plus de mélange avec l'ancienne version gardée par le navigateur). **À chaque nouvelle version, changer ce numéro dans `index.html`, `operateur.html` et `js/config.js`** (le test `v519.mjs` le vérifie).
- Vérification complète : syntaxe et analyse de tout le code (ESLint), 252 écrans (admin PC et téléphone, opérateur, 3 langues, 2 thèmes), orthographe FR / NL / EN, programme du boîtier recompilé (0 avertissement) avec ses essais et son simulateur, Supabase (journaux, conseils de sécurité).
- Tests : `tests/v519.mjs` (et `v515.mjs` ajouté à `npm run tout`).
- Point de retour : v5.18 = commit 112cfd6.

## v5.25 (essai « design-test ») — nouveau design et corrections après une vérification complète

**Design** (détails : `DESIGN.md`) : Dashboard en nombres (vert = plein, orange = à moitié, rouge = vide), en cartes ou en liste ;
un tiroir touché s'ouvre en fenêtre (le tiroir en grand, ses pains, ➕ pour les places vides, Retirer, Encore bon, ⇄ Déplacer, Modifier) ;
bouton **Machine / Classique** (Classique = l'ancien affichage, sans changement) ; l'opérateur a aussi le Dashboard.

**Corrections** (rien ne change dans la façon de travailler) :
- Fenêtre « ⇄ Déplacer du pain » : elle montrait les titres de la vue machine ; elle a de nouveau ses vrais titres.
- La fenêtre d'un tiroir ne remonte plus en haut quand l'écran se met à jour (vente, relevé), et ne s'ouvre plus toute seule sur une autre page.
- « Remplir » commencé puis oublié (appli fermée) : la machine restait « porte ouverte » pour toujours. Maintenant : un bandeau dans
  Détails machine (« Reprendre » / « Clore ce Remplir »), et le Remplir est clos tout seul après 4 h (`interventionMaxHours` dans `js/config.js`) ;
  ce qui était déjà validé (inventaire, retrait) reste.
- Ventes retirées deux fois du stock : un relevé lu AVANT un inventaire mais traité APRÈS (page admin fermée, téléphone sans réseau)
  ne retire plus les ventes une 2e fois (elles restent comptées dans les chiffres).
- Une même panne envoyait deux notifications (« ECF_38 » et « 16/38 ») : une seule maintenant (fonction `ingest`).
- « Remplir » fait sans réseau, appli fermée avant le retour du réseau, et un autre appareil avait écrit entre-temps : le Remplir était
  mis de côté. Maintenant il est refait sur les dernières données et envoyé (message « modification faite sans réseau envoyée »).
- Avec les mois, l'historique grossit : il est gardé dans IndexedDB (le stockage habituel du navigateur est limité à 5 Mo) et
  l'entretien des 30 s ne recopie plus tout l'historique (1 ms au lieu de 29 ms avec 400 jours × 35 machines).
- Compte opérateur : il peut LIRE les relevés des boîtiers 4G (sinon son stock n'était pas à jour), toujours sans pouvoir y écrire ni effacer.
- L'ancien code du simulateur de la version test est retiré (plus utilisé, mais il relisait les données pour rien).
- Version **5.25.0** partout (`?v=5.25.0`) : après la publication, les téléphones prennent tous les nouveaux fichiers.

**Supabase** (rien n'a été changé dans Supabase) :
- Le jour où cette version remplace le vrai site : remplacer le code de la fonction `ingest` par `supabase/functions/ingest/index.ts`
  (Deploy, « Verify JWT » toujours désactivé) ; et pour créer le compte opérateur, utiliser la nouvelle version de `supabase/operateur-compte.sql`.
- Dès maintenant (sécurité, ne change rien au site) : Authentication → Sign In / Providers → désactiver « Allow new users to sign up »
  (personne ne peut plus se créer un compte tout seul ; ton compte continue de marcher).
- Autre appli du même Supabase (« Preuve de livraison ») : `supabase/preuve-livraison-securite.sql` est prêt et essayé (verrou de 15 min
  après 5 mots de passe faux), **pas installé**.
- « Leaked password protection » : seulement avec l'abonnement Pro (ton Supabase est en gratuit) ; rien à faire.
- Tests : `tests/v525.mjs`, `tests/sql/operateur.test.mjs`, `tests/sql/preuve-livraison.test.mjs`.
- Point de retour : v5.23 = commit 6e9d66f.

