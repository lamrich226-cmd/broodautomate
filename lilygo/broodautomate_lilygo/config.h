// ============================================================
// BROODAUTOMATE — Réglages du boîtier 4G (LE SEUL FICHIER À MODIFIER)
// Carte : LILYGO T-A7670E  ·  Arduino IDE : « ESP32 Dev Module »
// ============================================================
#pragma once

// ---------- 1. Mode de fonctionnement ----------
//   0 = NORMAL : lit la machine et envoie à Supabase (à mettre sur la machine)
//   1 = ESSAI 4G : sans machine, envoie seulement un « signal de vie » toutes les 2 minutes
//   2 = ESSAI LIAISON RS232 : sans 4G, envoie « TEST » sur les fils de la machine et regarde s'il revient
//       (pont entre les broches 18 et 19, ou entre les broches 2 et 3 de la prise du module MAX3232)
#define MODE  1

// ---------- 2. Clé secrète de CE boîtier ----------
// Donnée par Broodautomate (menu Technique → Boîtiers 4G → « Ajouter un boîtier »).
// v1.5 : Broodautomate peut aussi donner le programme COMPLET, déjà rempli (clé, carte SIM, mode) : rien à écrire ici.
// Une clé différente par boîtier. Ne la donne à personne.
#define DEVICE_KEY  "COLLE_ICI_LA_CLE_DU_BOITIER"

// ============================================================
//  AU MOMENT DE PRÉPARER UN BOÎTIER, DEUX CHOIX À FAIRE :
//    CHOIX A — la carte SIM  : Digi / Proximus / Mobile Vikings… OU 1NCE   → section 3 ci-dessous
//    CHOIX B — la machine     : FAS Power Lift (DDCMP)  OU  FAS 480 (DEX)   → section 5 bis (PROTOCOLE)
//  Rien d'autre à changer : la clé du boîtier (section 2) est déjà remplie si Broodautomate a donné le programme complet.
// ============================================================

// ---------- 3. CHOIX A : Carte SIM ----------
#define APN      "internet.proximus.be"   // Mobile Vikings (réseau Proximus). Autres : Digi Portugal "internet", 1NCE "iot.1nce.net". Si ça ne marche pas, le boîtier essaie aussi web.be et mworld.be
#define SIM_PIN  ""                       // vide si la carte SIM n'a pas de code PIN (conseillé)
//   • Carte 1NCE  → mettre ECOUTE_UDP et ENVOI_UDP à 1 (économise la data 4G ; « Lire maintenant » instantané)
//   • Carte Digi, Proximus, Mobile Vikings…  → laisser ECOUTE_UDP et ENVOI_UDP à 0
#define ECOUTE_UDP 0                      // v1.5 : 1 = carte 1NCE : le boîtier écoute le port UDP 3000 (« lire » envoyé par le
                                          //        Device Controller de 1NCE = lecture tout de suite) ; 0 = comme avant (Digi…)
#define ENVOI_UDP  0                      // v1.6 : 1 = (avec ECOUTE_UDP 1) relevés et signaux de vie envoyés par UDP via 1NCE (~15 fois moins
                                          //        de données qu'en HTTPS) ; sans confirmation du serveur, repli automatique sur HTTPS

// ---------- 4. Supabase (ne pas changer) ----------
#define SERVER_URL    "https://ujvihkryzjrawamekwpu.supabase.co/functions/v1/ingest"          // relevés et signaux de vie
#define DEMANDE_URL   "https://ujvihkryzjrawamekwpu.supabase.co/rest/v1/rpc/ba_boitier"       // bouton « Lire maintenant »
#define SUPABASE_KEY  "sb_publishable_s6F8C6S_gDlh68L5BfJ47Q_coFMjWKI"                        // clé publique (pas secrète)

// ---------- 5. Machine (mêmes réglages que le câble RS232 de Broodautomate) ----------
#define MACHINE_BAUD     9600     // vitesse de la commande 90 de la machine
#define SURVEILLE_VENTES_SEC 120  // le boîtier lit la machine toutes les N secondes sur le câble RS232 (gratuit : aucune data 4G) ;
                                  //        dès qu'une vente, une porte ou une erreur apparaît, le relevé part tout de suite. 0 = pas de surveillance
                                  //        v1.7 : 120 (2 min) au lieu de 30 : la machine enregistre chaque lecture dans sa mémoire, inutile de la lire si souvent
#define READ_EVERY_MIN   60       // sans surveillance (SURVEILLE_VENTES_SEC 0) : lecture de la machine toutes les N minutes
                                  // (avec RELEVE_ALLEGE 0 : relevé de contrôle au moins toutes les N minutes, comme avant)
#define HEARTBEAT_MIN    30       // « je suis vivant » au moins toutes les N minutes, même sans changement
#define DEMANDE_EVERY_SEC 120     // bouton « Lire maintenant » de Broodautomate : le boîtier regarde toutes les N secondes
                                  // s'il y a une demande (120 = réponse en 2 à 3 min) ; 0 = bouton désactivé
// ---------- CHOIX B : la machine branchée sur CE boîtier ----------
//   1 = FAS Power Lift (EVA-DTS DDCMP)  ← distributeurs de pain (Melrose et les 48). CONSEILLÉ.
//   2 = FAS 480 (DEX-UCS)               ← seulement la machine du garage.
//   0 = reconnaissance automatique       ← À ÉVITER sur une Power Lift : pour chercher une 480, le boîtier
//                                          envoie un signal que la Power Lift n'attend pas (v1.8).
#define PROTOCOLE        1        // v1.8 : 1 = Power Lift (défaut) ; 2 = FAS 480 (garage) ; 0 = auto (déconseillé)
#define DEX_LECTURE_SEC  300      // v1.4 FAS 480 : la machine ne prévient pas quand elle vend : le boîtier la lit toutes les N secondes sur le câble RS232 (gratuit)
#define DEX_RECAP_MIN    120      // v1.4 FAS 480 : relevé de contrôle envoyé en 4G au moins toutes les N minutes même sans changement (sinon : seulement vente ou erreur nouvelle)
#define LIRE_APRES_ENVOI_MACHINE 1  // 1 = quand la machine envoie elle-même (télémétrie = 1 : vente, porte…),
                                    //     le boîtier relit la machine juste après pour mettre les ventes à jour

// ---------- 5 bis. v1.7 : relevés allégés (moins de data 4G) ----------
#define RELEVE_ALLEGE       1     // 1 = après le premier relevé complet, le boîtier n'envoie que ce qui a changé : ventes (toujours complètes),
                                  //     événements NOUVEAUX seulement, température si elle bouge. Sa mémoire tient après une coupure de courant.
                                  // 0 = comme la v1.6 (tout le journal de la machine à chaque relevé)
#define RELEVE_CONTROLE_MIN 360   // relevé de contrôle (compteurs + température) au moins toutes les N minutes, même sans changement
#define TEMP_ECART_DIXIEMES 10    // la température part dès qu'elle a bougé de 1,0 °C (10 dixièmes) depuis la dernière envoyée
#define RELEVE_COMPLET_H    24    // un relevé complet (tout le journal) au moins toutes les N heures, par sécurité

// ---------- 6. Moniteur série ----------
#define DETAILS_DDCMP    1        // 1 = affiche chaque trame échangée avec la machine (utile pour les essais)

// ---------- 7. Broches (carte LILYGO T-A7670, ne pas changer) ----------
#define MODEM_TX_PIN       26     // ESP32 → modem
#define MODEM_RX_PIN       27     // modem → ESP32
#define MODEM_PWRKEY_PIN    4
#define MODEM_RESET_PIN     5
#define BOARD_POWERON_PIN  12
// Module MAX3232 (fils Dupont) : VCC → 3V3, GND → GND, TXD → 18, RXD → 19
#define MACHINE_RX_PIN     18     // reçoit le « TXD » du module MAX3232
#define MACHINE_TX_PIN     19     // envoie vers le « RXD » du module MAX3232
