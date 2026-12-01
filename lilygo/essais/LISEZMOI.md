# Essais du programme du boîtier (sur ordinateur)

Ces fichiers ne vont PAS dans le LILYGO : ils servent à vérifier le programme sur un ordinateur.

- `test_boitier.cpp` : la liaison DDCMP contre une fausse machine FAS (lecture normale, machine muette, télémétrie,
  bloc abîmé, bloc reçu deux fois, session ouverte par la machine…), l'heure belge, la préparation des envois.
  `g++ -std=gnu++17 -O1 test_boitier.cpp -o t && ./t releve.txt`
- `gen_vecteurs.js` + `test_equivalence.cpp` : compare le moteur du boîtier au moteur du logiciel (`js/serial.js`) :
  trames identiques octet par octet, même liste de sécurité, même découpe du flux.
  `node gen_vecteurs.js ../../js/serial.js v.txt && g++ -std=gnu++17 test_equivalence.cpp -o eq && ./eq v.txt`
- `sim/` : le programme complet (`boitier.cpp`) avec un modem A7670 et une machine simulés.
  `./lancer.sh <scénario> <mode>` ; scénarios : `normal`, `coupure`, `cle`, `sans_nitz`, `sans_heure`, `boucle` (mode 2),
  `demande` (bouton « Lire maintenant »), `demande_essai` (mode 1), `sql_absente` (fonction ba_boitier pas encore créée),
  `evenement` (la machine envoie elle-même, puis lecture de contrôle), `reglage` (délai de « Lire maintenant » réglé à 15 min dans l'admin), `rafale` (envois de la machine juste après chaque
  lecture : pas de lectures en boucle), `vente` (v1.3 : vente détectée en 30 s, machine muette dans son menu), `brut` (v1.3 : « Flux brut » complet, puis lecture normale allégée). `dex` (v1.4 : FAS 480 reconnue, vente, erreur nouvelle, machine muette). 3ᵉ paramètre facultatif : `SURVEILLE_VENTES_SEC`.
- `test_dex.cpp` (v1.4) : la lecture DEX d'une FAS 480 contre une fausse machine DEX (sonde, lecture complète, blocs abîmés, machine muette) et le filtre allégé (erreurs nouvelles, une température, G85/SE). `g++ -std=gnu++17 -I../broodautomate_lilygo test_dex.cpp -o t_dex && ./t_dex [relevé 480 réel facultatif]`. Sans paramètre : relevé inventé.
- `test_filtre.mjs` + `filtre_outil.cpp` : le relevé allégé est lu par Broodautomate exactement comme l'original (`node test_filtre.mjs`). Résultat : `console.txt` (Moniteur série), `envois.txt` (fonction ingest),
  `rpc.txt` (fonction ba_boitier).
- **v1.7 (relevés allégés)** — toutes les données sont INVENTÉES (`releves_inventes.mjs` : machine au format Power Lift, horloge
  arrêtée comme sur le terrain) :
  - `test_allege.mjs` + `allege_outil.cpp` : la logique de `filtre.h` sur 19 lectures (envoi ou pas, complet ou allégé, avec ou
    sans température, envoi perdu, mémoire effacée), puis Broodautomate (`js/reel.js`) ET la fonction `ingest` (sa vraie
    `lireReleve`) lisent les relevés allégés exactement comme les complets : mêmes ventes, mêmes nouveaux événements, mêmes
    notifications, même porte. `node test_allege.mjs` (g++ ; Node 22.6 ou plus récent).
  - `test_allege_sim.mjs` : le programme complet dans le simulateur, en HTTPS et en UDP (scénarios `allege` puis
    `allege_redemarrage` = coupure de courant : même dossier, mémoire permanente retrouvée) et avec l'ancien `config.h`
    de la v1.6.2 (`sim/config_v162.h`) gardé tel quel. `node test_allege_sim.mjs` (g++ et bash).
  - `sim/Preferences.h` : fausse mémoire permanente (NVS) dans des fichiers `nvs_<espace>_<clé>.txt`, limite de 4000 caractères
    comme sur l'ESP32 ; le simulateur affiche le nombre d'écritures (`nvs=` dans la ligne RESUME).
