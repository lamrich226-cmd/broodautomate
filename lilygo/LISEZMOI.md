# Boîtier 4G Broodautomate — LILYGO T-A7670E (programme v2.0.1)

Le boîtier reste branché sur la prise RS232 de la machine FAS. Il fait trois choses :

1. **Toutes les 2 minutes** (v1.7 ; 30 secondes avant), il lit la machine sur le câble RS232 (liste 2, comme le câble :
   rien n'est remis à zéro). Cette lecture ne coûte **aucune data 4G**. Dès qu'une vente, une porte ou une erreur apparaît,
   le relevé part **tout de suite** — depuis la v1.7, **allégé** : seulement ce qui a changé (voir juste en dessous).
   Sans nouveauté, rien n'est envoyé, sauf un relevé de contrôle toutes les 6 heures (température) et le signal de vie
   toutes les 30 minutes.
2. **Quand la machine envoie d'elle-même** (télémétrie = 1 : vente, porte…), son envoi part **tout de suite**,
   puis le boîtier relit la machine pour mettre les ventes à jour.
3. **Bouton « 📡 Lire maintenant »** dans Broodautomate : toutes les 2 minutes, le boîtier demande à Supabase
   s'il y a une demande. Si oui, il lit la machine et envoie le relevé (réponse en 2 à 3 minutes).

Broodautomate (PC ou téléphone) traite ces relevés exactement comme un relevé par câble : ventes retirées des pains
les plus anciens, stock, porte, température, coupures, erreurs de la machine dans les Alertes.

**Sécurité** : le boîtier ne fait que lire. Il n'envoie jamais de commande d'écriture ni d'effacement :
toute autre trame est bloquée avant l'envoi (même liste de sécurité que le logiciel).

---

## Mise à jour v1.7 → v2.0.1 : plus de « refuse l'accès » ni de « 10 START sans réponse »

**Ce qui change dans le dialogue avec la machine** (les deux pannes venaient de là) :
- après le dernier accusé (ACK), le boîtier se tait 700 ms : la machine ne remplace plus son code d'accès ;
- il n'envoie plus jamais de NACK : c'est ce qui rendait la machine muette ;
- 1 seconde de silence avant chaque START ;
- si la machine refuse quand même le code 0000, il réessaie tout de suite, une fois, avec `02 01 00 00` (code de secours) et
  le dit à Broodautomate (« code de secours utilisé »).

**Aussi** : mémoire libre du boîtier et derniers messages avant une panne visibles dans le détail du boîtier ; Power Lift ou
FAS 480 choisie dans `config.h` (`PROTOCOLE`, 1 par défaut) au lieu d'une recherche automatique ; relevé géant, mémoire ou
compteur de ventes abîmés refusés. La mise à jour à distance (`maj.h`) est écrite mais **pas activée** : rien ne se
télécharge tout seul.

**Ordre** : aucun. Broodautomate v5.40.1 (appli et serveur) marche avec les boîtiers v1.7 **et** v2.0.1.

**Téléverser sur un boîtier déjà en service** (même boîtier dans Broodautomate : historique, ventes et alertes restent) :
1. Technique → 📡 Boîtiers 4G → 🔑 sur ce boîtier → « Créer une nouvelle clé » → **FAS Power Lift** et la carte SIM → **Télécharger le
   programme complet**. À faire juste avant de téléverser (l'ancienne clé ne marche plus dès que la nouvelle est créée).
2. Décompresse, ouvre `broodautomate_lilygo.ino`, carte **ESP32 Dev Module**, le bon port, **Téléverser**.
3. Moniteur série (115200) : `Broodautomate — boîtier 4G LILYGO v2.0.1`, puis `[Mémoire] Retrouvée` (rien n'est renvoyé en double).
4. Dans Broodautomate, la version du boîtier devient « v2.0.1 1NCE UDP ».

Si tu as gardé le dossier du boîtier : remplace les **9 autres fichiers** et garde ton `config.h`, en y mettant `PROTOCOLE 1`.

**Revenir à la v1.7** : mets les 8 fichiers du programme v1.7 (historique GitHub, commit `62fe35c`) à côté de ce `config.h`, téléverse.

**Vérifié sur ordinateur le 02/01/2027** : compilation pour l'ESP32 (« ESP32 Dev Module », cartes esp32 3.3.12 et 2.0.17) sans
erreur ni avertissement, avec le `config.h` donné par le site et ceux des v1.6.2 et v1.7 ; passage v1.7.0 → v2.0.1 dans le
simulateur (mémoire retrouvée, ventes complètes). **Pas encore vérifié** : sur un vrai boîtier et une vraie machine.

---

## Mise à jour v1.6 → v1.7 : relevés allégés (moins de data 4G)

**Ce qui change.** Le premier relevé d'une machine part en entier. Ensuite le boîtier compare chaque lecture à ce que le
serveur a déjà reçu et n'envoie que :
- les **compteurs de ventes, TOUJOURS en entier** (ID1, ID5, VA1, DA2, PA1, PA2, LA1, EA3) : chaque relevé redonne les
  totaux de toutes les sélections, une vente ne peut donc jamais se perdre (même si un relevé se perd en route) ;
- les **événements nouveaux ou changés** (pannes EA1/EA2 et MA5*ERROR, coupures, porte) ; les anciens ne sont plus renvoyés ;
- la **température** quand elle a bougé de 1 °C (une seule ligne : la plus récente) et dans le relevé de contrôle (6 h) ;
- la ligne `MA5*BOITIER*PARTIEL`, qui dit à Broodautomate « les autres événements n'ont pas changé ».

Sur le vrai relevé de la Power Lift : **2,9 Ko → 1,6 Ko** pour une vente (−45 %). Le relevé part **en entier** à la première
lecture, après « Lire maintenant » ou « Flux brut », si le boîtier est mis sur une autre machine (n° et modèle de la ligne
ID1) ou si les compteurs reculent, si un événement disparaît du journal de la machine, et au moins une fois par jour.

**Coupure de courant** : ce que le serveur a reçu est gardé dans la mémoire permanente de l'ESP32 (NVS, comme une petite
clé USB intérieure). Le boîtier la retrouve en redémarrant : il ne renvoie pas tout le journal. Cette mémoire n'avance
qu'**après** la confirmation du serveur (« Reçu par Supabase » ou « Confirmé par Supabase (UDP) ») : un relevé perdu repart
avec le suivant.

**Ordre obligatoire** : 1) publier **Broodautomate v5.37.0** et l'ouvrir une fois sur chaque appareil (PC, téléphones :
il se met à jour) ; 2) seulement ensuite, téléverser le boîtier v1.7. (Une appli plus ancienne prendrait de vieilles
pannes pour des nouvelles au relevé complet du jour.)

**Boîtier déjà en service** — même boîtier dans Broodautomate : historique, ventes, pains chargés et mis,
alertes, tout reste. Deux façons :
- **Tu as encore le dossier `broodautomate_lilygo` de ce boîtier sur ton PC** (avec son `config.h`) : télécharge le
  nouveau programme (étape 3, point 2), remplace les **8 autres fichiers** et **garde ton `config.h`** (il contient la clé
  du boîtier). Ouvre `broodautomate_lilygo.ino`, téléverse. Ton ancien `config.h` marche tel quel (réglages v1.7 par défaut).
  Facultatif : dans ton `config.h`, `SURVEILLE_VENTES_SEC 30` → `120` (lecture de la machine toutes les 2 min).
- **Tu n'as plus ce dossier** : Technique → 📡 Boîtiers 4G → 🔑 sur ce boîtier → **Télécharger le programme complet** →
  téléverse tout de suite (l'ancienne clé ne marche plus dès que la nouvelle est créée).

**Nouveaux boîtiers** : « Ajouter un boîtier » → programme complet : il est déjà en v1.7 (après la publication).

**Ce que montre le Moniteur série (115200)** :
```
[Mémoire] Vide : le premier relevé sera complet (tout le journal de la machine), ensuite seulement ce qui change.
[Relevé] Complet (première lecture de cette machine) : … → … octets.
[Envoi] ✔ Confirmé par Supabase (UDP).
…
[Relevé] Allégé (seulement ce qui a changé, ventes) : … → … octets.
```
Le 2e nombre est ce qui part en 4G : sur la Power Lift, environ 2 900 octets pour un relevé complet, 1 600 pour une vente.
Après une coupure : `[Mémoire] Retrouvée (gardée malgré l'arrêt) : machine « … », N groupes d'événements déjà envoyés…`.
La commande `etat` ajoute une ligne « Relevés allégés : mémoire remplie (… groupes d'événements…) ». Dans Broodautomate, la
version du boîtier devient « v1.7.0 1NCE UDP ».

**Réglages** (`config.h`, section 5 bis ; absents d'un ancien `config.h` = valeurs ci-dessous) :
`RELEVE_ALLEGE 1` (0 = comme la v1.6 : tout le journal à chaque relevé), `RELEVE_CONTROLE_MIN 360`,
`TEMP_ECART_DIXIEMES 10` (1,0 °C), `RELEVE_COMPLET_H 24`. Commande `oublie` du Moniteur série : efface la mémoire (le relevé
suivant part en entier) ; inutile en temps normal, le boîtier voit tout seul qu'il a changé de machine.

**Compilation vérifiée** pour l'ESP32 (« ESP32 Dev Module », carte esp32 2.0.17 et 3.3.12), avec le nouveau `config.h` et
avec celui de la v1.6.2 : aucune erreur, aucun avertissement. Le programme utilise `Preferences.h`, fourni avec la carte
esp32 : rien à installer. **Pas encore vérifié** : sur la vraie carte (mémoire NVS) et la vraie machine. Si l'Arduino IDE
affiche une erreur au téléversement, copie-la à Claude.

## Mise à jour v1.4 → v1.5 : carte 1NCE, « Lire maintenant » instantané (à tester)

**Programme complet, déjà rempli.** Dans Broodautomate (Technique → 📡 Boîtiers 4G → **Ajouter un boîtier**), tu choisis
la **carte SIM** (Digi ou 1NCE). La fenêtre de la clé propose **⬇️ Télécharger le programme complet (.zip)** : le dossier
`broodautomate_lilygo` avec les 10 fichiers, et `config.h` déjà rempli (`MODE 0`, la clé de CE boîtier, l'APN de la carte,
l'écoute UDP pour 1NCE). Décompresse, ouvre `broodautomate_lilygo.ino`, téléverse : **rien à écrire**.
Boîtier déjà déclaré : bouton 🔑 « Nouvelle clé » (la nouvelle clé remplace l'ancienne : téléverse le nouveau programme).
Le fichier contient la clé secrète du boîtier : ne le donne à personne. Il est fabriqué dans le navigateur (rien n'est envoyé).

- **Digi** (`ECOUTE_UDP 0`, APN `internet`) : rien ne change, tout marche comme en v1.4 (vérifié : sur 14 scénarios
  du simulateur, les envois vers Supabase sont identiques à ceux de la v1.4, et le Moniteur série aussi).
- **1NCE** (`ECOUTE_UDP 1`, APN `iot.1nce.net`) : en plus, le boîtier ouvre le port UDP **3000** et l'écoute. Le
  **Device Controller** de 1NCE peut lui envoyer `lire` : le boîtier lit la machine tout de suite et envoie le relevé à
  Supabase (quelques secondes), même si rien n'a changé. Il répond à 1NCE `RECU lire` (visible dans le portail 1NCE :
  Device Inspector) ; au démarrage il envoie `OUVERT v1.5 …` à 1NCE (`udp.os.1nce.com:4445`). Un autre message est seulement
  affiché. Les relevés partent toujours en HTTPS, filtrés, comme avant. Dans Broodautomate, la version s'affiche « v1.5 1NCE ».
- Un message qui arrive pendant un envoi HTTPS n'est pas perdu ; si le modem ferme la liaison UDP, elle est rouverte (1 min).

### v1.6.2 (14/11/2026) : corrections après la vérification complète

- **N° des envois UDP tiré au hasard au démarrage** (avant : il repartait à 1 ; le serveur, qui garde en mémoire les n° déjà
  traités, pouvait prendre les premiers envois d'un boîtier redémarré pour des doublons).
- **Plus de « RECU lire N »** quand tout passe en UDP : le résultat de la lecture (confirmé par « ok n° ») suffit.
- **Message d'état court** envoyé à Broodautomate (« La machine ne répond pas (10 START sans réponse). ») : l'explication est
  ajoutée par l'appli ; avant, le texte complet était coupé à 240 caractères et faisait partir chaque signal de vie en 2 paquets.
  Le Moniteur série affiche toujours le texte complet.
- Mise à jour : Technique → Boîtiers 4G → 🔑 sur le boîtier → « Télécharger le programme complet » → téléverser. La version
  affichée dans Broodautomate devient « v1.6.2 1NCE UDP ».

### v1.6.0 / v1.6.1 : envoi par UDP (carte 1NCE, `ENVOI_UDP 1`)

- Avec `ECOUTE_UDP 1` et `ENVOI_UDP 1` dans `config.h`, le boîtier envoie ses signaux de vie et relevés **en UDP** vers `udp.os.1nce.com:4445` au lieu du HTTPS (~6 Ko par échange à cause du TLS ; en UDP : quelques centaines d'octets).
- Le message JSON (sans la clé du boîtier : c'est la carte SIM qui l'identifie) est découpé en morceaux `U1|<n° d'envoi>|<n° du morceau>|<nombre de morceaux>|<texte>` (440 octets au plus ; limite 1NCE : 508).
- 1NCE les transmet (Cloud Integrator) à la fonction Supabase `ingest-udp`, qui recolle les morceaux, les confirme par `ok <n° d'envoi>` et les passe à `ingest`.
- **L'UDP reste le mode normal.** Sans confirmation après 30 s, le boîtier renvoie une fois ; sans confirmation encore, il **garde le relevé** et réessaie en UDP toutes les 10 min (pas d'HTTPS pour une panne brève).
- **Repli HTTPS** : seulement après `UDP_REPLI_MIN` (120) minutes sans AUCUNE confirmation **et** si l'HTTPS marche à ce moment-là (réseau et Supabase en bon état : le problème vient donc de l'UDP, de 1NCE ou de son webhook). Si l'HTTPS ne marche pas non plus, c'est le réseau : le boîtier reste en UDP.
- En repli, la version du boîtier affiche « REPLI » ; l'UDP est retenté toutes les `UDP_REESSAI_MIN` (30) minutes et le boîtier y revient dès qu'il remarche. Au-delà de 40 morceaux (~17 Ko), le message part en HTTPS.
- À mettre en service seulement après : SQL `v528.sql`, fonctions `ingest-udp` et `ingest`, secret `INGEST_UDP_SECRET`, webhook 1NCE (voir `PLAN-ENVOI-UDP.md`). `ENVOI_UDP 0` = comme la v1.5.2.
- **v1.6.1 : plus aucun appel HTTPS en mode UDP.** La demande arrive par UDP (« lire N »), son résultat repart par UDP (champs `fait`, `dok`, `dmsg` du message suivant, noté dans `ba_demandes` par `ingest-udp`). Le boîtier ne demande plus « y a-t-il une demande ? » en HTTPS : le réglage « Lire maintenant » (15/30/60 min) ne sert plus qu'en repli HTTPS.

### v1.5.2 : « lire N » (bouton « Lire maintenant » de Broodautomate, instantané)
Le message UDP peut maintenant être **`lire 42`** (ou `lire 42 b` pour le relevé complet) : le boîtier lit la machine tout de suite
et rend le résultat à la demande n° 42 de Broodautomate (au lieu de la chercher au prochain passage). Un simple `lire` marche toujours.
Tout autre texte après le nombre = simple `lire`. Dans Broodautomate : Technique → Boîtiers 4G → saisir le **n° ICCID** de la carte 1NCE ;
la fonction `lire-1nce` (Supabase) envoie alors l'ordre par l'API 1NCE. Si l'ordre se perd, la demande reste en attente et le boîtier la prend à son passage habituel.

### v1.5.1 : correction de l'écoute 1NCE (le « lire » n'arrivait pas)
Constaté sur un vrai boîtier : après l'envoi de `OUVERT` à 1NCE, le modem « collait » la liaison d'écoute à l'adresse de 1NCE
(`10.60.8.90:4445`, visible avec `AT+CIPOPEN?`) et refusait le `lire` du Device Controller, qui arrive d'une autre adresse
(`10.60.11.35:4445`). Après `AT+CIPCLOSE=0` puis `AT+CIPOPEN=0,"UDP",,,3000` (sans envoyer), le `lire` est arrivé.
**v1.5.1** : la liaison 0 ne fait qu'**écouter** le port 3000 ; les messages vers 1NCE partent par la liaison 1 (port local 3001).
Si la liaison 1 ne s'ouvre pas, le boîtier le dit dans le Moniteur série et revient à l'ancien fonctionnement.
Pour une carte Digi (`ECOUTE_UDP 0`), rien ne change.

### Essai avec la carte 1NCE
1. Portail 1NCE : **Configuration → Internet Breakout** → **Europe (Frankfurt)** (1NCE OS ne marche qu'avec Frankfurt,
   N. Virginia ou Tokyo ; en mode automatique, une carte en Belgique devrait déjà passer par Frankfurt). À faire AVANT
   d'allumer le boîtier.
2. Carte SIM : détache le format **nano** de la carte 3-en-1 ; insère-la **carte LILYGO débranchée** (puce vers la carte).
3. Broodautomate : **Ajouter un boîtier** (carte **1NCE**), ou 🔑 « Nouvelle clé » sur le boîtier existant → télécharge
   le programme → Arduino IDE → **Téléverser** → **Moniteur série**, vitesse 115200.
4. Dans le Moniteur série, attends `[4G] ✔ Réseau … adresse 10.…` puis `[UDP] ✔ Le boîtier écoute le port 3000`.
5. Portail 1NCE : **1NCE OS → Device Controller** → ta carte (ICCID) → **UDP** → Port **3000** → Data `lire` →
   Request Mode **Send now** → **Send Data**.
6. Attendu (quelques secondes) : `[UDP] ✔✔ MESSAGE REÇU … « lire »`, puis `[UDP] Lecture demandée par « lire » terminée`
   et `[Envoi] ✔ Reçu par Supabase`. Dans Broodautomate, l'heure de la dernière lecture du boîtier change.
   **Sans machine branchée** (essai sur la table) : tu verras `MESSAGE REÇU … « lire »` puis « lecture impossible » :
   c'est normal, l'essai de l'écoute est réussi.
7. Refais l'essai après 5 minutes, puis après 30 minutes sans rien faire : le boîtier doit toujours entendre.
8. Si ça ne marche pas : copie tout le texte du Moniteur série (lignes `[UDP]` et `[4G]`) et envoie-le. Le programme
   affiche aussi les messages du modem qu'il ne comprend pas (lignes `[UDP] (modem) …`).

*(Historique v1.5 : pendant l'essai, « Lire maintenant » était réglé sur 1 h. Depuis la v1.6, tout passe en UDP : ce réglage
ne sert plus qu'aux boîtiers en HTTPS et il est caché quand tous les boîtiers ont une carte 1NCE.)*
Console du Moniteur série : `udp` envoie un petit message de test à 1NCE.

---

## Mise à jour v1.3 → v1.4 : un seul programme pour la Power Lift et la FAS 480

Le boîtier **reconnaît tout seul** la machine branchée, au démarrage : il envoie un « ENQ » (05) ; une machine DEX (FAS 480/5) répond
« DLE 0 » (10 30), une Power Lift ne répond rien. Rien à choisir, rien à programmer. (Pour forcer : `PROTOCOLE 1` = Power Lift, `2` = 480.)

- **FAS 480/5** : à régler UNE fois à la main sur la machine : **commande 90 = 6, sortie RS232**. La 480 ne prévient pas quand elle vend :
  le boîtier la lit toutes les `DEX_LECTURE_SEC` secondes (300) sur le câble (gratuit, lecture seule, aucun compteur remis à zéro).
- **Data 4G** : l'envoi n'a lieu que s'il y a du nouveau (vente, nouvelle erreur), sinon au plus toutes les `DEX_RECAP_MIN` minutes (120)
  et le signal de vie. Le relevé de la 480 (~3 Ko) est allégé avant l'envoi (`filtre.h`, `allegerDex`) : ID, heure, ventes totales, ventes
  par sélection, **une seule température** (la plus récente), erreurs **nouvelles** seulement → environ 300 octets. La première lecture après
  un démarrage sert de référence : les vieilles erreurs de la machine ne déclenchent pas de notification.
- **Reconnaissance après panne** : si la machine ne répond plus du tout (6 essais ratés de suite), le boîtier refait la reconnaissance
  (au plus toutes les 15 min).
- Dans Broodautomate, la version du boîtier s'affiche « v1.4 DEX » pour une 480.
- **Côté Broodautomate** : le lecteur de relevés (`js/evadts-parser.js`) lit aussi les températures `MA5*TEMP` et les ventes par sélection
  d'une 480. Rien d'autre ne change (aucune commande SQL).
- À téléverser comme d'habitude. **Ton `config.h` actuel peut rester tel quel** : les nouveaux réglages ont une valeur par défaut. Copie les
  NOUVEAUX fichiers du dossier (surtout `dex_moteur.h`, `filtre.h`, `boitier.cpp`).
- Vérifié sur ordinateur : `essais/test_dex.cpp` (fausse machine DEX, sonde, blocs abîmés, filtre, erreurs nouvelles), simulation complète
  `essais/sim` scénario `dex` (reconnaissance, vente, erreur nouvelle, machine muette) ; les scénarios Power Lift donnent les mêmes résultats
  qu'avec la v1.3 ; compilation ESP32 réussie. **Pas encore essayé sur la vraie 480 avec le boîtier** : premier essai à faire.
- **Power Lift** : le boîtier lui envoie un seul octet 05 au démarrage (reconnaissance). Si une Power Lift s'en trouvait perturbée, mets
  `PROTOCOLE 1` dans `config.h`.

---

## Mise à jour v1.2 → v1.3 : ventes en direct et relevés allégés

- **Surveillance des ventes** : `SURVEILLE_VENTES_SEC` (30 par défaut, `0` = comme avant : une lecture par heure). Le boîtier lit
  la machine toutes les 30 s ; la lecture passe par le câble, pas par la 4G. Un relevé n'est envoyé que s'il y a du nouveau.
- **Filtre** (`filtre.h`) : avant l'envoi, le boîtier retire les lignes que Broodautomate n'utilise pas (caisse CA*, jetons,
  lecteur de carte, réglages…) et ne garde que les **nouvelles** températures. Le nombre de lignes (SE) et le contrôle G85 sont
  recalculés : c'est un vrai relevé EVA-DTS. Un relevé abîmé (G85 faux) part tel quel et Broodautomate le refuse comme avant.
  Résultat sur un vrai relevé : 3 159 → environ 1 900 octets (−40 %), environ 1 900 → 1 000 sans les anciennes températures.
- **Machine dans son menu** : si la machine ne répond pas (tu règles un prix), le boîtier ne donne l'alerte qu'au 3ᵉ essai raté
  de suite, puis espace ses essais (2 min, puis 5 min). Le message dit maintenant que la machine est peut-être dans son menu.
- **Flux brut** (Broodautomate → Technique → onglet « Flux brut ») : un bouton, jamais automatique. Il demande au boîtier UN relevé complet,
  **sans filtre**, affiché ligne par ligne avec sa traduction. Le boîtier le prend comme « Lire maintenant » (au plus tard au délai réglé dans
  Boîtiers 4G). Nécessite la commande SQL de `supabase/v515.sql` (colonne `brut`). Un ancien boîtier (v1.1/v1.2) envoie déjà tout : ça marche aussi.
- **Un envoi de la machine identique au précédent** n'est pas renvoyé (pas de rafale d'envois).
- À téléverser comme d'habitude (Arduino IDE). **Ton `config.h` actuel peut rester tel quel** (clé, mode, APN) : la nouvelle ligne
  `SURVEILLE_VENTES_SEC` y a une valeur par défaut. Copie seulement les NOUVEAUX fichiers du dossier (surtout `filtre.h`).
- À surveiller les premiers jours : si la machine se comporte mal pendant les lectures (affichage, bruit du pavé…), mets
  `SURVEILLE_VENTES_SEC 120` ou `0` dans `config.h`. Vérifié sur ordinateur seulement (faux boîtier + fausse machine).
- Vérifié : `essais/test_filtre.mjs` (le relevé allégé est lu par Broodautomate exactement comme l'original), `essais/test_boitier.cpp`
  (62 essais), simulateur `sim/lancer.sh vente 0` (vente envoyée en 4 à 30 s, machine muette de 15 à 28 min sans fausse alerte).

---

## Mise à jour v1.1 → v1.2 : « Lire maintenant » réglable à distance

- Nouveau : le délai de « Lire maintenant » se règle **dans Broodautomate** (admin → Technique → Boîtiers 4G :
  15 min, 30 min ou 1 h). Le boîtier le reçoit à son prochain passage chez Supabase : **plus besoin de brancher
  l'ordinateur** pour le changer. Tant que rien n'est réglé, il garde `DEMANDE_EVERY_SEC` (2 min).
- À faire une seule fois : la commande SQL n° 23 de `supabase/notifications-sauvegarde.sql`, puis téléverser ce programme
  (Arduino IDE, comme d'habitude ; `config.h` ne change pas : garde ta clé `DEVICE_KEY`).
- Le Moniteur série écrit : « Réglage reçu de Broodautomate : « Lire maintenant » vérifié toutes les 15 min. »
- Vérifié sur ordinateur : programme compilé pour l'ESP32 (26 % de la mémoire), simulateur `sim/lancer.sh reglage 0`
  (8 passages en 95 min au lieu de 45, la demande est prise au passage suivant), 61 essais de `test_boitier.cpp`.

## Mise à jour v1.0 → v1.1 (boîtier déjà installé)

1. **Supabase** : dans Broodautomate, page **Technique** → **📡 Boîtiers 4G** → **📋 Commandes SQL** (replié sous **🛠 Installation** une fois un boîtier ajouté).
   Fais seulement les commandes **10 à 17** (marquées 🆕), une par une, comme la première fois. La fonction « ingest » ne change pas.
2. **Programme** : télécharge le nouveau ZIP (lien plus bas), **Extraire tout**, ouvre `broodautomate_lilygo.ino`.
   Dans l'onglet **config.h**, remets **ta** ligne `DEVICE_KEY`, ton `APN` et `MODE 0`. Téléverse.
3. **Moniteur série** : au démarrage, tu dois voir
   `Lecture chaque 60 min ; envois de la machine acceptés à tout moment ; « Lire maintenant » vérifié toutes les 120 s`.
4. **Broodautomate** : le bouton **📡 Lire maintenant** apparaît (page Technique → Boîtiers 4G, et page **Détails**
   de la machine). Clique : « ⏳ Demande envoyée », puis « 📥 Le boîtier lit la machine », puis « ✅ Lue à … ».

---

Installation complète, dans l'ordre : **1 Supabase → 2 Broodautomate → 3 Arduino → 4 essai 4G → 5 essai de la liaison → 6 sur la machine.**

## 1. Supabase (une seule fois)

### a) 17 commandes SQL
Dans Broodautomate : page **Technique** → onglet **📡 Boîtiers 4G** → bouton **📋 Commandes SQL** (replié sous **🛠 Installation** une fois un boîtier ajouté).
Les 17 commandes y sont, chacune avec un bouton **Copier** (elles sont aussi dans `supabase/4g-boitiers.sql`).
Les commandes 1 à 9 servent aux boîtiers, les commandes 10 à 17 au bouton « Lire maintenant ».

Pour chaque commande : Supabase → ton projet → **SQL Editor** → **New query** → efface tout → colle → **Run** →
« Success » → commande suivante. Si une commande répond « already exists », elle est déjà faite : passe à la suivante.
Puis, dans Broodautomate, clique sur **J'ai fini : vérifier**.

### b) La fonction « ingest » (elle reçoit les envois des boîtiers)
Bouton **📋 Fonction « ingest »** dans la même partie (le code est aussi dans `supabase/functions/ingest/index.ts`).
*(Depuis la v5.36.0, la fonction a 3 fichiers de plus : `ventes.ts`, `fenetre.js`, `evadts-parser.js`, dans le même dossier — pour les notifications « chaque vente » et « plus de pain ». Avec seulement `index.ts`, tout marche comme avant. Voir `LISEZMOI.md` à la racine.)*
1. Supabase → ton projet → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nom : **ingest** (exactement).
3. Efface le code d'exemple, colle le code (bouton **Copier le code**), puis **Deploy function**.
4. Ouvre la fonction **ingest** → **Details** (ou Settings) → **désactive « Verify JWT »** (« Enforce JWT verification ») → **Save**.
   Le boîtier se présente avec sa propre clé secrète, pas avec un compte.

## 2. Broodautomate : déclarer le boîtier
Page **Technique** → onglet **📡 Boîtiers 4G** → **Ajouter un boîtier** : un nom (par ex. « Boîtier Midi »), la **carte SIM**
(v1.5 : Digi ou 1NCE) et la machine. La fenêtre donne le **programme complet** à télécharger (v1.5, conseillé : rien à écrire,
passe directement à l'étape 3, point 3) et, pour l'ancienne méthode, la ligne à copier :

```
#define DEVICE_KEY  "…32 caractères…"
```

Elle ne s'affiche **qu'une seule fois** (Supabase ne garde que son empreinte). Si tu la perds : bouton 🔑 « Nouvelle clé ».
Une clé différente par boîtier.

Dans **Mes machines**, le « N° de plaque » de la machine doit être le numéro que la machine annonce dans le Moniteur série
(`Who Are You accepté : n° « 20216417 »`, 8 chiffres). Sinon Broodautomate ne compte rien et affiche l'alerte
« relevé d'une autre machine ».

## 3. Arduino IDE : programme du boîtier
1. Arduino IDE 2 avec la carte **esp32 (Espressif)** déjà installée (Gestionnaire de carte).
2. Télécharge le programme : https://lamrich226-cmd.github.io/broodautomate/lilygo/broodautomate_lilygo.zip
   (aussi : bouton **⬇️ Programme du boîtier** dans Broodautomate). Clic droit sur le fichier → **Extraire tout**.
   Les 10 fichiers doivent rester ensemble dans le dossier `broodautomate_lilygo`.
   v1.5 : avec le **programme complet** de l'étape 2, `config.h` est déjà rempli : saute le point 4.
   Arduino IDE → **Fichier → Ouvrir** → `broodautomate_lilygo.ino`.
3. **Outils → Type de carte → esp32 → ESP32 Dev Module.**
4. Onglet **config.h** (le SEUL fichier à modifier) :
   - `MODE` : 1 pour le premier essai (voir plus bas) ;
   - `DEVICE_KEY` : remplace toute la ligne par celle copiée à l'étape 2 ;
   - `APN` : `internet.proximus.be` pour Mobile Vikings, `internet` pour Digi, `iot.1nce.net` pour 1NCE ;
   - `SIM_PIN` : vide (enlève le code PIN de la carte SIM dans un téléphone, c'est plus simple).
   Les autres réglages ont déjà la bonne valeur (lecture chaque heure, bouton vérifié toutes les 2 minutes).
5. Antenne 4G vissée sur la prise **LTE** (pas GPS), carte SIM insérée (carte éteinte), câble USB-C **de données**.
6. **Outils → Port** : le port COM du LILYGO. Clique sur la flèche **Téléverser**.
7. **Outils → Moniteur série**, vitesse **115200**.

## 4. Essai 4G sans machine (`MODE 1`)
Le Moniteur série doit afficher, en 1 à 2 minutes :
```
[4G] Modem prêt …
[4G] ✔ Réseau : Proximus, signal 21/31, adresse 10.…
[Heure] 30/10/2026 04:19:03 (heure belge, …)
[Envoi] Signal de vie (… octets)…
[Envoi] ✔ Reçu par Supabase (réponse 200).
```
Dans Broodautomate, le boîtier passe **🟢 En ligne** (« Mode essai 4G »). Il renvoie un signal toutes les 2 minutes.
Tu peux déjà essayer le bouton **📡 Lire maintenant** : en mode essai, le boîtier répond
« Lecture impossible : boîtier en mode essai » (c'est normal, il n'est pas branché sur une machine).

## 5. Essai de la liaison RS232 (`MODE 2`)
Mets `#define MODE 2`, téléverse. Le modem reste éteint.
- **Essai A** : un fil Dupont entre les broches **18** et **19** du LILYGO (module débranché).
- **Essai B** : module MAX3232 branché (VCC → **3V3**, GND → GND, **TXD → 18**, **RXD → 19**), et un fil entre les
  trous **2** et **3** de la prise DB9 du module.

Toutes les 2 secondes : `✔ OK : « TEST » est revenu` = la liaison fonctionne.
`PAS DE RETOUR` à l'essai B = **échange les deux fils 18 et 19** (sur certains modules, TXD et RXD sont marqués à l'envers),
puis recommence.

## 6. Sur la machine (`MODE 0`)
1. Mets `#define MODE 0`, téléverse.
2. Machine : commande **90** = EVA-DTS DDCMP, sortie RS232, adresse **1**, vitesse **9600**, télémétrie **0** pour commencer
   (voir l'essai de la télémétrie plus bas). « Erase Interim Data » reste à **0**.
   **Ne jamais utiliser** « Erase Interim Data » ni « Immediate Erasing ».
3. **Branchement module ↔ machine** : les broches **2 et 3 doivent être croisées** (le module et la machine envoient
   tous les deux sur leur broche 2). Deux façons :
   - **Adaptateur « null modem » DB9 mâle-femelle** (ex. Amazon AK-610513-000-I, « Mini-adaptateur modem nul »,
     broches 2-3 / 3-2) entre le module et la machine : rien à câbler. Vérifie d'abord que la porte ferme avec
     l'adaptateur en place. Un adaptateur « 1:1 » ou un simple changeur de genre ne croise rien : il ne marche pas.
   - **3 fils Dupont mâle-femelle** : machine **2** → trou **3** du module, machine **3** → trou **2** du module,
     machine **5** → trou **5** du module.
4. Alimente le LILYGO avec un **chargeur USB 5 V / 2 A** (avec le port USB d'un PC, il redémarre quand la 4G émet).
5. Moniteur série (PC portable branché) :
```
[RS232] Lecture de contrôle (liste 2)…
[RS232] ← Who Are You accepté : n° « 20216417 » …
[RS232] Données complètes : 2791 octets reçus.
[Envoi] ✔ Reçu par Supabase (réponse 200).
```
6. Dans Broodautomate : premier relevé = point de départ (alerte « Premier relevé »), puis les ventes arrivent toutes seules
   (chaque heure, tout de suite avec la télémétrie, ou avec le bouton **📡 Lire maintenant**).

## 7. Essai de la télémétrie (ventes envoyées tout de suite) — sur UNE machine d'abord
Le manuel de la Power Lift ne dit pas ce que la machine envoie avec la télémétrie (ventes ? porte ? erreurs ?).
Cet essai le montre. Le boîtier v1.1 doit être installé et lire la machine normalement (étape 6).
1. Garde le PC branché sur le LILYGO, Moniteur série ouvert.
2. Machine : commande **90** → change **seulement** « télémétrie » de 0 à **1**. Ne touche à rien d'autre
   (surtout pas « Erase Interim Data » ni « Immediate Erasing »).
3. Fais **une vente** (achète un pain), puis ouvre et ferme la porte.
4. Regarde le Moniteur série. Si la machine envoie, tu vois :
```
[RS232] ← START (la machine ouvre une session)
[Relevé] … octets envoyés par la machine → à envoyer
[Envoi] ✔ Reçu par Supabase (réponse 200).
[RS232] Envoi de la machine reçu : lecture de contrôle pour mettre les ventes à jour.
```
   et la vente apparaît dans Broodautomate en 1 à 2 minutes.
5. **Copie tout le texte du Moniteur série et envoie-le à Claude** : il dira ce que la machine envoie vraiment.
6. Si rien n'arrive après la vente, ou si le Moniteur série affiche `La machine reprend la main à chaque essai`,
   remets la télémétrie à **0** (commande 90). Le boîtier continue alors avec la lecture chaque heure et le bouton.

### Commandes du Moniteur série (dépannage)
Tape dans la case du haut puis Entrée :
- `etat` : résumé (réseau, signal, heure, lectures, envois, demande en cours) ;
- `lire` : lit la machine tout de suite ;
- `envoi` : envoie l'état du boîtier tout de suite ;
- `demande` : regarde tout de suite s'il y a une demande « Lire maintenant » ;
- `oublie` (v1.7) : efface la mémoire des relevés allégés (le relevé suivant part en entier) ;
- une commande AT, par ex. `AT+CSQ` (signal) : réponse du modem.

### Messages fréquents
| Message | Que faire |
|---|---|
| `Le modem ne répond pas` / `Brownout detector` | chargeur 5 V / 2 A, interrupteur de la carte, câble USB |
| `Carte SIM : …` / `demande un code PIN` | SIM bien enfoncée (carte éteinte), enlever le code PIN |
| `Pas de réseau` | antenne sur la prise **LTE** (pas GPS), couverture 4G, forfait de la SIM. Le boîtier essaie tout seul les 3 opérateurs belges (≈ 4 min) |
| `Réseau trouvé mais pas de données` | APN dans config.h |
| `Échec (code 401)` | `DEVICE_KEY` : clé de CE boîtier, copiée en entier |
| `Échec (code 404)` | fonction **ingest** pas déployée (étape 1b) |
| `Échec (code 713)` | DNS : signal faible ou réseau instable, le boîtier réessaie tout seul |
| `[Demande] ✖ La fonction « ba_boitier » n'existe pas encore` | commandes SQL **10 à 17** (étape 1a) |
| `[Demande] ✖ Clé du boîtier inconnue` | `DEVICE_KEY` (même clé que pour les envois) |
| `[Demande] ✖ Supabase refuse la clé publique` | ne pas modifier `SUPABASE_KEY` dans config.h (reprendre le ZIP) |
| `La machine ne répond pas (10 START sans réponse)` | fils 2/3 croisés (ou adaptateur null modem), fils 18/19, vitesse, commande 90 |
| `La machine reprend la main…` | télémétrie de la commande 90 à remettre à 0 |
| `Trame incomplète abandonnée` (une fois de temps en temps) | sans gravité si la lecture se termine quand même par `Données complètes` (la machine renvoie le bloc) |

## Données mobiles
v1.7 : les relevés allégés (1,6 Ko au lieu de 2,9 Ko pour une vente sur la Power Lift) et le relevé de contrôle toutes les
6 h au lieu de chaque heure réduisent encore les données des relevés ; le signal de vie (toutes les 30 min) ne change pas.

Chaque échange en HTTPS coûte environ 5 à 9 Ko. Le boîtier v1.1 passe chez Supabase **toutes les 2 minutes**
(bouton « Lire maintenant ») : environ **100 à 200 Mo par mois** et par boîtier, plus les relevés (peu : seulement
quand quelque chose change). C'est sans problème avec un forfait Mobile Vikings de quelques Go.
Pour une carte avec très peu de données (1NCE : 500 Mo pour 10 ans), dans config.h :
`DEMANDE_EVERY_SEC 0` (bouton désactivé) ou `600` (réponse en 10 minutes), et `HEARTBEAT_MIN 60`.

## Ce qui a été vérifié
- **Sur ordinateur (v1.7)** : logique du filtre sur 19 lectures inventées et sur le vrai relevé de la Power Lift (mémoire :
  254 caractères, très loin de la limite de 4000 de la NVS) ; Broodautomate et la fonction `ingest` lisent les relevés allégés
  exactement comme les complets (ventes, stock, alertes, notifications, porte) ; programme complet dans le simulateur en
  HTTPS et en UDP, coupure de courant (mémoire retrouvée, journal pas renvoyé), ancien `config.h` de la v1.6.2 ;
  toutes les anciennes vérifications du simulateur (`essai_udp.sh`) ; compilation pour l'ESP32 (carte esp32 2.0.17 et 3.3.12,
  nouveau et ancien `config.h`, aucun avertissement avec `-Wall -Wextra`). **Pas encore vérifié** : la vraie carte.
- **Sur ordinateur (v1.5)** : compilation pour l'ESP32 (esp32 2.0.9, « ESP32 Dev Module ») sans avertissement, en version
  Digi et 1NCE, et le programme complet tel qu'il sort de Broodautomate ; simulateur : écoute UDP avec les 5 façons
  possibles dont le modem peut donner un message reçu (la vraie n'est pas encore connue), `lire` reçu pendant un envoi
  HTTPS, liaison fermée par le modem puis rouverte, relevé identique envoyé quand même ; version Digi identique à la v1.4
  sur 14 scénarios (`essais/sim/essai_udp.sh`, relevé inventé). **Pas encore vérifié** : sur le vrai modem avec la carte
  1NCE (le texte exact que l'A7670E donne quand un message UDP arrive, l'écoute UDP pendant les envois HTTPS, le délai
  du Device Controller).
- **Sur la vraie machine (30/10/2026, v1.0)** : 4G Mobile Vikings, envoi HTTPS vers Supabase, module MAX3232 (fils 2/3 croisés),
  lecture complète de la Power Lift (2791 octets, liste 2) reçue par Supabase.
- **Sur ordinateur (v1.1)** : compilation pour l'ESP32 (esp32 3.3.12, « ESP32 Dev Module »), sans avertissement, dans les 3 modes ;
  même liaison DDCMP que `js/serial.js`, octet par octet (27 000 trames) ; programme complet avec modem et machine simulés :
  demande « Lire maintenant » (relevé identique envoyé quand même), mode essai, fonction absente, envoi de la machine
  suivi d'une lecture, envois de la machine juste après chaque lecture (pas de lectures en boucle) ; les 17 commandes SQL
  dans une vraie base PostgreSQL (droits, mauvaise clé, autre boîtier) ; Broodautomate avec un faux Supabase (bouton,
  suivi de la demande, échec, pas de réponse, boîtier hors ligne, ancien programme, envoi partiel de la machine).
- **Pas encore vérifié** : la v1.1 sur la vraie carte (en-tête « apikey » du modem vers la base) et la télémétrie = 1
  de la machine (étape 7). Au premier essai, copie le texte du Moniteur série s'il y a un problème.
