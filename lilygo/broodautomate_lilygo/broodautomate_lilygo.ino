// ============================================================
// BROODAUTOMATE — Boîtier 4G pour distributeur FAS (LILYGO T-A7670E) — v2.0.1
//
// Ce fichier ne contient que ce mode d'emploi : le programme est dans les
// autres onglets. LE SEUL ONGLET À MODIFIER EST « config.h ».
//
// 1. Outils → Type de carte → esp32 → « ESP32 Dev Module »
// 2. Onglet config.h : MODE, DEVICE_KEY (clé donnée par Broodautomate), APN
// 3. Téléverser (flèche →), puis Outils → Moniteur série, vitesse 115200
//
// Onglets :
//   config.h        réglages (mode, clé du boîtier, carte SIM, broches)
//   boitier.cpp     programme principal (lecture, envois, Moniteur série)
//   ddcmp_moteur.h  liaison RS232 EVA-DTS DDCMP (copie du moteur du logiciel)
//   modem.h         modem 4G (réseau, heure, HTTPS ; v1.5 : écoute et envoi UDP pour la carte 1NCE)
//   dex_moteur.h    v1.4 : lecture de la FAS 480 (DEX-UCS)
//   horloge.h       heure belge (été / hiver)
//   envoi.h         préparation des envois
//   filtre.h        v1.3 : retire du relevé les lignes inutiles avant l'envoi 4G (moins de data)
//                   v1.7 : relevé allégé « seulement ce qui a changé » et sa mémoire
//   maj.h           mise à jour à distance (écrite, pas encore activée)
//
// v2.0.1 : plus de « refuse l'accès » ni de « 10 START sans réponse » : 700 ms de silence après le dernier ACK, jamais de NACK,
//        1 s de silence avant START, code de secours 02 01 00 00 après un refus (une fois, signalé à Broodautomate).
//        Ton config.h d'avant marche tel quel ; mets-y PROTOCOLE 1 (Power Lift) ou 2 (FAS 480).
// v1.7 : relevés ALLÉGÉS. Après le premier relevé complet d'une machine, le boîtier n'envoie que ce qui a changé :
//        compteurs de ventes (toujours complets : aucune vente perdue), événements NOUVEAUX seulement (le journal de la
//        machine n'est plus répété à chaque relevé), température si elle bouge de 1 °C. Il garde en mémoire permanente
//        (NVS) ce que le serveur a confirmé : rien n'est renvoyé après une coupure de courant. Un relevé complet au moins
//        une fois par jour et à chaque « Lire maintenant ». Relevé de contrôle toutes les 6 h (avant : chaque heure).
//        Surveillance toutes les 2 min (avant : 30 s). Ton config.h d'avant marche tel quel (valeurs par défaut).
//        Commande « oublie » (Moniteur série) : efface la mémoire, à faire si le boîtier change de machine.
// v1.6 : carte 1NCE : les relevés, signaux de vie et résultats de « Lire maintenant » partent en UDP (quelques centaines d'octets
//        au lieu de ~6 Ko en HTTPS), confirmés par le serveur ; plus aucun appel HTTPS en fonctionnement normal.
//        Repli sur l'HTTPS seulement si l'UDP est muet depuis 2 h alors que l'HTTPS marche (réglages ENVOI_UDP… dans config.h).
//        La version du programme (ex. 1.6.1) est affichée dans Broodautomate : Technique → Boîtiers 4G.
// v1.6.2 : n° des envois UDP au hasard au démarrage, plus de « RECU » en tout-UDP, message d'état court.
// v1.5 : carte 1NCE : écoute UDP (« Lire maintenant » instantané par le Device Controller de 1NCE).
//        Broodautomate (Technique → Boîtiers 4G → « Ajouter un boîtier ») donne le programme COMPLET, déjà
//        rempli (clé, carte SIM, mode 0) : il suffit de l'ouvrir et de téléverser.
// v1.4 : un seul programme pour la Power Lift et la FAS 480 (reconnaissance automatique).
// v1.3 : surveillance des ventes toutes les SURVEILLE_VENTES_SEC secondes sur le câble (gratuit) : une vente,
// une porte ou une erreur est envoyée tout de suite ; relevés allégés (filtre.h).
// v1.1 : lecture chaque heure (READ_EVERY_MIN), envois de la machine acceptés à
// tout moment (télémétrie = 1) puis relecture des ventes, bouton « Lire maintenant »
// de Broodautomate (vérifié toutes les DEMANDE_EVERY_SEC secondes).
//
// Sécurité : le boîtier ne fait que LIRE la machine (liste 2). Il n'envoie
// jamais de commande d'écriture ni d'effacement : toute autre trame est
// bloquée avant l'envoi.
// ============================================================
