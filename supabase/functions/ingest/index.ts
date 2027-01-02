// ============================================================
// Broodautomate — fonction « ingest » (v5.9 ; v5.25 : une seule notification pour une panne écrite deux fois ; v5.36.0 : ventes, ruptures de pain
// et choix des notifications par appareil) : reçoit les envois des boîtiers 4G (LILYGO)
// et envoie les NOTIFICATIONS (cloche de la page admin + appli Android + iPhone / ordinateur).
// Supabase → Edge Functions → ingest → Code → remplacer TOUT le code de index.ts par celui-ci → Deploy.
// v5.36.0 : 3 autres fichiers vont AVEC index.ts, dans le même dossier de la fonction : ventes.ts, fenetre.js, evadts-parser.js
// (Edge Functions → ingest → Code → « + » pour ajouter un fichier ; ou « supabase functions deploy ingest » qui prend tout le dossier).
// S'ils manquent, la fonction marche comme avant : seules les notifications de ventes et de ruptures de pain n'arrivent pas.
// « Verify JWT » (ou « Enforce JWT verification ») reste DÉSACTIVÉ : le boîtier
// s'identifie avec SA clé secrète (table devices), pas avec un compte.
//
// Ce que fait la fonction :
// 1. vérifie la clé du boîtier (seule son empreinte SHA-256 est dans la base) ;
// 2. note « vu à » et l'état du boîtier (signal, version, état de la lecture, porte) ;
// 3. garde le relevé EVA-DTS (s'il y en a un) dans la table device_reports ;
// 4. NOUVEAU : repère les NOUVEAUX événements du relevé (pannes, coupures, froid, produit épuisé…)
//    → table ba_notifications (cloche de la page) + notification sur les téléphones (Firebase) ;
// 5. NOUVEAU : appel {"veille":1} toutes les 15 min (tâche pg_cron) : boîtier muet depuis 2 h,
//    porte restée ouverte 15 min, notifications pas encore envoyées ;
// 6. répond {"ok":true,"t":<heure UTC>} : le boîtier se met à l'heure avec « t ».
// 7. v5.39 : note les COUPURES DE COURANT (table ba_coupures, supabase/v539.sql) : redémarrage du boîtier (dernier message avant,
//    heure du démarrage) et coupures du journal de la machine → notification « coupure » : la date, le début, la fin et la durée au
//    plus, et ce qui a été coupé. Chaque coupure est annoncée une fois (colonne notifie_at) ; la veille annonce celles qui ne l'ont
//    pas encore été (les anciennes comprises), ensemble : une seule notification sur le téléphone, qui les donne toutes.
// Broodautomate (PC ou téléphone) traite ensuite les relevés comme un relevé par câble.
//
// Notifications sur Android : secret « FCM_SERVICE_ACCOUNT » (Edge Functions → Secrets) =
// tout le contenu du fichier JSON « compte de service » de Firebase. Sans ce secret, la cloche
// de la page marche quand même ; seuls les téléphones ne sonnent pas.
// ============================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

// Clé « secret » du projet : fournie par Supabase à la fonction (jamais écrite dans le code)
function cleServeur(): string {
  try {
    const o = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const k = o.default ?? Object.values(o)[0];
    if (typeof k === "string" && k) return k;
  } catch (_e) { /* ancienne clé ci-dessous */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", cleServeur(), { auth: { persistSession: false, autoRefreshToken: false } });

const reponse = (o: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
async function sha256(t: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const texte = (v: unknown, max: number) => (v == null ? "" : String(v)).slice(0, max);
const nombre = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ==== DÉBUT LOGIQUE PURE (testée hors Supabase) ====
// Textes des codes : repris du catalogue de la page Alertes (js/alertes.js), gravité p = panne, s = à surveiller, i = information
const CODES_EVA: Record<string, [string, string]> = {"EA":["Monnayeur : défaut non précisé","p"],"EAA":["Entrée des pièces bloquée","p"],"EAB":["Problème de rendu de la monnaie","p"],"EAC":["Fausses pièces détectées","s"],"EAD":["Validateur de pièces bloqué","p"],"EAE":["Trieur de pièces bloqué","p"],"EAF":["Distributeur de monnaie bloqué","p"],"EAG":["Rendeur de monnaie bloqué","p"],"EAH":["Goulotte de rejet bloquée","p"],"EAI":["Entrée de la caisse bloquée","p"],"EAJ":["Erreur de programmation du monnayeur","s"],"EAK":["Erreur de programmation de la matrice de prix","s"],"EAL":["Validateur de pièces en panne","p"],"EAM":["Trieur de pièces en panne","p"],"EAN":["Distributeur de monnaie en panne","p"],"EAO":["Carte électronique du monnayeur en panne","p"],"EAP":["Alimentation du monnayeur en panne","p"],"EAQ":["Afficheur de crédit en défaut","p"],"EAR":["Erreur de communication du monnayeur","p"],"EAS":["Pièce refusée","i"],"EAU":["Code d'erreur MDB du monnayeur","p"],"EA1A":["Cassette de pièces retirée","s"],"EAV":["Modification du monnayeur","i"],"EAW":["Aucun défaut trouvé (monnayeur)","i"],"EAX":["Défaut causé par un client (monnayeur)","s"],"EAY":["Défaut causé par le technicien (monnayeur)","s"],"EAZ":["Autre défaut du monnayeur","p"],"EB":["Gobelets : défaut non précisé","p"],"EBA":["Carrousel de gobelets en défaut","p"],"EBB":["Contact « pile vide » en défaut","p"],"EBC":["Détecteur de gobelet en défaut","p"],"EBD":["Séparateur de gobelets en défaut","p"],"EBE":["Les gobelets n'arrivent pas","p"],"EBF":["Anneau de gobelets défectueux","p"],"EBG":["Mauvais gobelets","s"],"EBH":["Croix de Malte en défaut","p"],"EBI":["Bras de gobelet en défaut","p"],"EBJ":["Plus de gobelets","s"],"EBK":["Transport des gobelets en défaut","p"],"EBM":["Moteur de chute des gobelets en défaut","p"],"EBN":["Moteur d'avance des gobelets en défaut","p"],"EBV":["Modification du système de gobelets","i"],"EBW":["Aucun défaut trouvé (gobelets)","i"],"EBX":["Défaut causé par un client (gobelets)","s"],"EBY":["Défaut causé par le technicien (gobelets)","s"],"EBZ":["Autre défaut du système de gobelets","p"],"EC":["Électronique : défaut non précisé","p"],"ECA":["Alimentation électrique hors tolérance","p"],"ECB":["Fusible ou protection déclenché","p"],"ECC":["Transformateur hors tolérance","p"],"ECD":["Carte de commande en défaut","p"],"ECE":["Carte relais / interface en défaut","p"],"ECF":["Défaut de câblage ou de connexion","p"],"ECG":["Cames de minuterie en défaut","p"],"ECH":["Capteur optique en défaut","p"],"ECI":["Contact de porte bloqué","p"],"ECJ":["Micro-interrupteur en défaut","p"],"ECK":["Élément électrique annexe en défaut","p"],"ECL":["Horloge en défaut","p"],"ECM":["Erreur de la mémoire du programme","p"],"ECN":["Erreur de la mémoire vive (RAM)","p"],"ECO":["Erreur de la mémoire permanente","p"],"ECP":["File des tâches pleine","p"],"ECQ":["Circuit de sortie en défaut","p"],"ECR":["Trop de redémarrages du processeur","p"],"ECS":["Carte de l'afficheur en défaut","p"],"ECT":["Relais en défaut","p"],"ECU":["Pile de sauvegarde faible","s"],"EC1A":["Sécurité électrique à vérifier","p"],"EC1B":["Panneau de sélection en défaut","p"],"EC1C":["Sonde de température en défaut","p"],"EC1D":["Plus de papier dans l'imprimante","s"],"EC1E":["Compteur de ventes en défaut","p"],"EC1F":["Carte de sélection en défaut","p"],"EC1G":["Carte de distribution des produits en défaut","p"],"ECV":["Modification du système de commande","i"],"ECW":["Aucun défaut trouvé (électronique)","i"],"ECX":["Défaut causé par un client (électronique)","s"],"ECY":["Défaut causé par le technicien (électronique)","s"],"ECZ":["Autre défaut du système de commande","p"],"ED":["Boissons chaudes : défaut non précisé","p"],"EDA":["Boîte d'ingrédient en défaut","p"],"EDB":["Vis de dosage d'ingrédient en défaut","p"],"EDC":["Dose d'ingrédient incorrecte","s"],"EDD":["Moteur du mélangeur en défaut","p"],"EDE":["Chambre du mélangeur défectueuse","p"],"EDF":["Tuyaux ou bols de mélange défectueux","p"],"EDH":["Buse d'ingrédient défectueuse","p"],"EDI":["Électrovanne de dosage en défaut","p"],"EDJ":["Ingrédient épuisé","s"],"EDK":["Chaudière en défaut","p"],"EDL":["Fusible de la résistance grillé","p"],"EDM":["Thermostat de la chaudière défectueux","p"],"EDN":["Sécurité de surchauffe déclenchée","p"],"EDO":["Calcaire dans la chaudière","s"],"EDP":["Contrôle de niveau de la chaudière défectueux","p"],"EDQ":["Trop-plein de la chaudière","p"],"EDR":["Joint de la résistance défectueux","p"],"EDS":["Chaudière endommagée","p"],"EDT":["Moulin à café en défaut","p"],"EDU":["Doseur de café défectueux","p"],"ED1A":["Tête de distribution en défaut","p"],"EDV":["Modification des boissons chaudes","i"],"EDW":["Aucun défaut trouvé (boissons chaudes)","i"],"EDX":["Défaut causé par un client (boissons chaudes)","s"],"EDY":["Défaut causé par le technicien (boissons chaudes)","s"],"EDZ":["Autre défaut des boissons chaudes","p"],"EE":["Infuseur : défaut non précisé","p"],"EEA":["Moteur de l'infuseur en défaut","p"],"EEB":["Moteur du racleur en défaut","p"],"EEC":["Plaque filtrante bouchée ou changée","s"],"EED":["Papier filtre absent ou défectueux","s"],"EEE":["Bras du racleur en défaut","p"],"EEF":["Chambre d'infusion endommagée","p"],"EEG":["Piston de l'infuseur endommagé","p"],"EEH":["Minuterie de l'infuseur en défaut","p"],"EEI":["Carte électronique de l'infuseur en défaut","p"],"EEJ":["Contact du racleur défectueux","p"],"EEK":["Entraînement de l'infuseur en défaut","p"],"EEL":["Fuite dans l'infuseur","p"],"EEV":["Modification de l'infuseur / expresso","i"],"EEW":["Aucun défaut trouvé (infuseur)","i"],"EEX":["Défaut causé par un client (infuseur)","s"],"EEY":["Défaut causé par le technicien (infuseur)","s"],"EEZ":["Autre défaut de l'infuseur / expresso","p"],"EF":["Circuit d'eau : défaut non précisé","p"],"EFA":["Tuyau d'arrivée d'eau en défaut","p"],"EFB":["Filtre à eau à changer","s"],"EFC":["Vanne d'arrivée d'eau défectueuse","p"],"EFD":["Clapet anti-retour en défaut","p"],"EFE":["Régulateur de pression d'eau défectueux","p"],"EFF":["Réservoir d'eau en défaut","p"],"EFG":["Détection du niveau d'eau en erreur","p"],"EFH":["Vanne de distribution défectueuse","p"],"EFI":["Vanne de distribution entartrée","s"],"EFJ":["Fuite d'eau","p"],"EFK":["Sondes de niveau d'eau en défaut","p"],"EFL":["Plus d'eau","p"],"EFM":["Collecteur d'eau en défaut","p"],"EFN":["Tête de pompe à eau défectueuse","p"],"EFO":["Moteur de la pompe à eau défectueux","p"],"EFP":["Problème de qualité de l'eau","s"],"EFV":["Modification du circuit d'eau","i"],"EFW":["Aucun défaut trouvé (circuit d'eau)","i"],"EFX":["Défaut causé par un client (circuit d'eau)","s"],"EFY":["Défaut causé par le technicien (circuit d'eau)","s"],"EFZ":["Autre défaut du circuit d'eau","p"],"EG":["Armoire / porte : défaut non précisé","p"],"EGA":["Meuble de la machine endommagé","p"],"EGB":["Pieds de la machine manquants ou abîmés","s"],"EGC":["Serrure de porte en défaut","p"],"EGD":["Autocollants abîmés ou incorrects","s"],"EGE":["Éclairage en panne","s"],"EGF":["Façade abîmée ou manquante","s"],"EGK":["Verrou de sélection","s"],"EGL":["Voyant","s"],"EGM":["Bac d'égouttage absent","s"],"EGN":["Bac à déchets plein","s"],"EGP":["Ventilateur d'extraction en panne","p"],"EGQ":["Conduit d'extraction absent ou bouché","p"],"EGR":["Moteur d'extraction en défaut","p"],"EGS":["Porte ouverte","i"],"EGT":["Porte fermée","i"],"EGU":["Porte ou trappe de distribution en défaut","p"],"EGV":["Modification de l'armoire / porte","i"],"EGW":["Aucun défaut trouvé (armoire / porte)","i"],"EGX":["Défaut causé par un client (armoire / porte)","s"],"EGY":["Défaut causé par le technicien (armoire / porte)","s"],"EGZ":["Autre défaut de l'armoire / porte","p"],"EH":["Boissons froides : défaut non précisé","p"],"EHC":["Réservoir du carbonateur en défaut","p"],"EHF":["Pompe à sirop défectueuse ou bouchée","p"],"EHG":["Vanne à sirop défectueuse ou bouchée","p"],"EHH":["Tuyau de sirop défectueux ou bouché","p"],"EHI":["Plus de sirop","s"],"EHJ":["Joint de sirop défectueux","p"],"EHK":["Bouteille de CO2 vide ou basse","s"],"EHL":["Pression de CO2 hors réglage","s"],"EHM":["Fuite de CO2 ou d'eau","p"],"EHN":["Tuyau de CO2 défectueux ou bouché","p"],"EHO":["Manomètre de CO2 incorrect","s"],"EHP":["Joint du manomètre de CO2 défectueux","p"],"EHT":["Bain d'eau glacée trop chaud ou gelé","p"],"EHU":["Moteur de l'agitateur du bain en panne","p"],"EH1A":["Thermostat du bain froid défectueux","p"],"EH1B":["Niveau d'eau du bain trop bas","s"],"EH1C":["Pompe à eau du carbonateur défectueuse","p"],"EH1K":["Électroaimant de la porte de la machine à glaçons","p"],"EH1L":["Contact de niveau de la machine à glaçons défectueux","p"],"EH1M":["Vis de la machine à glaçons bloquée","p"],"EH1N":["Vanne du carbonateur bouchée ou défectueuse","p"],"EH1O":["Capteurs de niveau du carbonateur défectueux","p"],"EH1P":["Capteurs de niveau de la coupelle défectueux","p"],"EH1Q":["Coupelle d'alimentation vide","s"],"EH1R":["Nettoyage du circuit d'eau défectueux","p"],"EHV":["Modification des boissons froides","i"],"EHW":["Aucun défaut trouvé (boissons froides)","i"],"EHX":["Défaut causé par un client (boissons froides)","s"],"EHY":["Défaut causé par le technicien (boissons froides)","s"],"EHZ":["Autre défaut des boissons froides","p"],"EI":["Communication : défaut non précisé","p"],"EIA":["Pas de modem ni de radio","p"],"EIB":["Ligne téléphonique en panne","p"],"EIC":["Batterie du module de communication faible","s"],"EID":["Erreur de communication du serveur distant","s"],"EIE":["Pas de réseau étendu (WAN)","s"],"EIF":["Pas de réseau local (LAN)","s"],"EIG":["Serveur distant occupé","s"],"EIH":["Communication refusée par le réseau","s"],"EII":["Communication refusée par le serveur","s"],"EIJ":["Passerelle de communication non enregistrée","s"],"EIK":["Communication peu fiable","s"],"EIL":["La machine ne répond pas à la passerelle","p"],"EIM":["Prise de données de la machine non détectée","p"],"EIN":["Signal radio faible","s"],"EIO":["Erreur de communication machine ↔ passerelle","p"],"EIV":["Modification de la communication","i"],"EIW":["Aucun défaut trouvé (communication)","i"],"EIX":["Défaut causé par un client (communication)","s"],"EIY":["Défaut causé par le technicien (communication)","s"],"EIZ":["Autre défaut de la communication","p"],"EJ":["Distribution : défaut non précisé","p"],"EJA":["Porte de distribution en erreur (ancien code)","p"],"EJB":["Moteur de distribution en erreur","p"],"EJC":["Spirale ou chaîne bloquée","p"],"EJD":["Étagère ou tiroir mal inséré","p"],"EJE":["Le tambour ne tourne pas correctement","p"],"EJF":["Moteur du tambour défectueux","p"],"EJG":["Trappe de retrait du produit en défaut","p"],"EJH":["Règles d'hygiène (température) dépassées","p"],"EJI":["Ventilateur défectueux","p"],"EJJ":["Froid insuffisant ou givrage","p"],"EJK":["Thermostat défectueux","p"],"EJL":["Détecteur de distribution en erreur","p"],"EJM":["Système de distribution en erreur (ascenseur, bras, tapis)","p"],"EJV":["Modifications faites sur la machine","i"],"EJW":["Aucun défaut trouvé","i"],"EJX":["Vandalisme ou fraude","s"],"EJY":["Entretien nécessaire","s"],"EJZ":["Autre défaut de distribution","p"],"EK":["Système sans espèces 1 : défaut non précisé","p"],"EKA":["Lecteur de carte défectueux","p"],"EKB":["Unité de contrôle du lecteur en erreur","p"],"EKC":["Carte électronique du lecteur en panne","p"],"EKD":["Alimentation du lecteur en panne","p"],"EKE":["Carte refusée","i"],"EKF":["Programmation du lecteur incorrecte","s"],"EKG":["Carte non programmée","i"],"EKH":["Carte expirée","i"],"EKI":["Carte bloquée","i"],"EKJ":["Carte sur liste noire","i"],"EKK":["Mémoire des transactions pleine","s"],"EKL":["Module de sécurité (SIM) défectueux","p"],"EKM":["Erreur de communication du lecteur","p"],"EKU":["Code d'erreur MDB du lecteur","p"],"EKV":["Modification du système sans espèces 1","i"],"EKW":["Aucun défaut trouvé (sans espèces 1)","i"],"EKX":["Défaut causé par un client (sans espèces 1)","s"],"EKY":["Défaut causé par le technicien (sans espèces 1)","s"],"EKZ":["Autre défaut du système sans espèces 1","p"],"EK2":["Système sans espèces 2 : défaut non précisé","p"],"EK2A":["Lecteur de carte 2 défectueux","p"],"EK2B":["Unité de contrôle du lecteur 2 en erreur","p"],"EK2C":["Carte électronique du lecteur 2 en panne","p"],"EK2D":["Alimentation du lecteur 2 en panne","p"],"EK2E":["Carte refusée (lecteur 2)","i"],"EK2F":["Programmation du lecteur 2 incorrecte","s"],"EK2G":["Carte non programmée (lecteur 2)","i"],"EK2H":["Carte expirée (lecteur 2)","i"],"EK2I":["Carte bloquée (lecteur 2)","i"],"EK2J":["Carte sur liste noire (lecteur 2)","i"],"EK2K":["Mémoire des transactions pleine (lecteur 2)","s"],"EK2L":["Module de sécurité (SIM) du lecteur 2 défectueux","p"],"EK2M":["Erreur de communication du lecteur 2","p"],"EK2U":["Code d'erreur MDB du lecteur 2","p"],"EK2V":["Modification du système sans espèces 2","i"],"EK2W":["Aucun défaut trouvé (sans espèces 2)","i"],"EK2X":["Défaut causé par un client (sans espèces 2)","s"],"EK2Y":["Défaut causé par le technicien (sans espèces 2)","s"],"EK2Z":["Autre défaut du système sans espèces 2","p"],"EL":["Produit : défaut non précisé","p"],"ELA":["Échec de distribution du produit","p"],"ELB":["Produit épuisé","s"],"ELC":["Quantité d'eau hors réglage","s"],"ELD":["Quantité de sirop hors réglage","s"],"ELE":["Produit au niveau bas","s"],"ELV":["Modification des produits","i"],"ELW":["Aucun défaut trouvé (produit)","i"],"ELX":["Défaut causé par un client (produit)","s"],"ELY":["Défaut causé par le technicien (produit)","s"],"ELZ":["Autre défaut des produits","p"],"EM":["Micro-ondes : défaut non précisé","p"],"EMA":["Contrôle d'émission effectué","i"],"EMB":["Magnétron défectueux","p"],"EMC":["Commande du micro-ondes défectueuse","p"],"EMV":["Modification du micro-ondes","i"],"EMW":["Aucun défaut trouvé (micro-ondes)","i"],"EMX":["Défaut causé par un client (micro-ondes)","s"],"EMY":["Défaut causé par le technicien (micro-ondes)","s"],"EMZ":["Autre défaut du micro-ondes","p"],"EN":["Lecteur de billets : défaut non précisé","p"],"ENA":["Entrée des billets bloquée","p"],"ENB":["Trop de fraudes détectées","s"],"ENC":["Validateur de billets bloqué","p"],"END":["Empileur de billets bloqué","p"],"ENE":["Caisse à billets pleine","s"],"ENF":["Caisse à billets retirée","s"],"ENG":["Validateur de billets en panne","p"],"ENH":["Empileur de billets en panne","p"],"ENI":["Carte du lecteur de billets en panne","p"],"ENJ":["Alimentation du lecteur de billets en panne","p"],"ENK":["Erreur de communication du lecteur de billets","p"],"ENU":["Code d'erreur MDB du lecteur de billets","p"],"ENV":["Modification du lecteur de billets","i"],"ENW":["Aucun défaut trouvé (lecteur de billets)","i"],"ENX":["Défaut causé par un client (lecteur de billets)","s"],"ENY":["Défaut causé par le technicien (lecteur de billets)","s"],"ENZ":["Autre défaut du lecteur de billets","p"],"EO":["Réfrigération : défaut non précisé","p"],"EOA":["Sonde de température défaillante","p"],"EOB":["Commande du compresseur en défaut","p"],"EOC":["Compresseur en défaut","p"],"EOD":["Relais de démarrage du compresseur défectueux","p"],"EOE":["Sécurité de surchauffe du compresseur en défaut","p"],"EOF":["Condensateur du compresseur défectueux","p"],"EOG":["Tube capillaire obstrué ou plié","p"],"EOH":["Condenseur encrassé ou qui fuit","p"],"EOI":["Ventilateur du condenseur en panne","p"],"EOJ":["Évaporateur encrassé, givré ou qui fuit","p"],"EOK":["Ventilateur de l'évaporateur en panne","p"],"EOL":["Détendeur défectueux","p"],"EOM":["Fuite de gaz réfrigérant","p"],"EON":["Commande du dégivrage en défaut","p"],"EOO":["Thermostat de fin de dégivrage défectueux","p"],"EOP":["Résistances de dégivrage défectueuses","p"],"EOQ":["Évacuation des condensats en défaut","p"],"EOV":["Modification de la réfrigération","i"],"EOW":["Aucun défaut trouvé (réfrigération)","i"],"EOX":["Défaut causé par un client (réfrigération)","s"],"EOY":["Défaut causé par le technicien (réfrigération)","s"],"EOZ":["Autre défaut de la réfrigération","p"],"OA":["Demande d'opération","i"],"OAA":["Maintenance","i"],"OAB":["Contrôle qualité","i"],"OAC":["Livraison de la machine","i"],"OAD":["Livraison et installation","i"],"OAE":["Installation de la machine","i"],"OAF":["Échange de la machine","i"],"OAG":["Reprise de la machine","i"],"OAH":["Déplacement de la machine","i"],"OAI":["Formation du personnel","i"],"OAJ":["Désinfection de la machine","i"],"OAK":["Changement du filtre à eau","i"],"OAL":["Changement de prix","i"],"OAM":["Recette ou dosage modifié","i"],"OAN":["Contrôle des doses","i"],"OAO":["Changement de bouteille de CO2","i"],"OAP":["Contrôle de perte","i"],"OAQ":["Dégraissage de l'infuseur","i"],"OAR":["Stérilisation","i"],"OAS":["Rapport aux autorités","i"],"OAT":["Changement de produit","i"],"OAU":["Début de promotion","i"],"OA1A":["Fin de promotion","i"],"OA1B":["Tous les produits remplis","i"],"OA1C":["Produit rempli","i"],"OAV":["Modification (opération)","i"],"OAW":["Aucun défaut trouvé (opération)","i"],"OAX":["Causé par un client (opération)","i"],"OAY":["Causé par le service (opération)","i"],"OAZ":["Autre demande d'opération","i"],"OB":["Problème lié au service","s"],"OBA":["Mauvais chargement","s"],"OBB":["Porte laissée ouverte","s"],"OBC":["Produit bas ou épuisé","s"],"OBD":["Gobelets bas ou épuisés","s"],"OBE":["Produit défectueux","s"],"OBF":["Gobelets défectueux","s"],"OBG":["CO2 bas ou épuisé","s"],"OBH":["Seau à déchets plein ou mal placé","s"],"OBI":["Tuyau d'eaux usées mal placé","s"],"OBJ":["Prix incorrect","s"],"OBK":["Monnaie absente ou incorrecte","s"],"OBL":["Montage incorrect","s"],"OBM":["Intervention demandée","s"],"OBN":["Conduit d'extraction bouché","s"],"OBO":["Caisse pleine","s"],"OBP":["Monnayeur sale","s"],"OBQ":["Tuyau bouché par la saleté","s"],"OBR":["Lecteur de billets sale","s"],"OBS":["Moyen de paiement refusé","s"],"OBT":["Refroidissement insuffisant","p"],"OBV":["Modification (service)","i"],"OBW":["Aucun défaut trouvé (service)","i"],"OBX":["Causé par un client (service)","s"],"OBY":["Causé par le service (service)","s"],"OBZ":["Autre action de service","s"],"OC":["Problème causé par un client","s"],"OCA":["Vol","p"],"OCB":["Vandalisme","p"],"OCC":["Fente à pièces bouchée","s"],"OCD":["Liquide renversé dans la machine","s"],"OCE":["Fente à billets bouchée","s"],"OCF":["Hors service à cause d'une coupure de courant","p"],"OCG":["Coupure d'eau","s"],"OCH":["Accès à la machine obstrué","s"],"OCI":["Tentatives de fraude","s"],"OCJ":["Réseau du client coupé","s"],"OCK":["Réseau de communication de l'exploitant coupé","s"],"OCL":["Moyen de paiement mal programmé","s"],"OCM":["Machine pas prête : panne du système","p"],"OCN":["Machine pas prête : erreur de configuration","p"],"OCV":["Modification (client)","i"],"OCW":["Aucun défaut trouvé (client)","i"],"OCX":["Causé par un client","s"],"OCY":["Causé par le service (client)","s"],"OCZ":["Autre problème causé par un client","s"],"OD":["Visite de retour","i"],"ODA":["Pièce montée","i"],"ODB":["Monnayeur remplacé","i"],"ODC":["Groupe froid remplacé","i"],"ODD":["Réparation après vandalisme","i"],"ODE":["Visite de relations publiques","i"],"ODF":["Contrôle d'un travail précédent","i"],"ODV":["Modification (visite)","i"],"ODW":["Aucun défaut trouvé (visite)","i"],"ODX":["Causé par un client (visite)","i"],"ODY":["Causé par le service (visite)","i"],"ODZ":["Autre visite","i"],"OE":["Historique de la machine","i"],"OEA":["Appel hors des heures de bureau","i"],"OEB":["Changement de configuration des pièces","i"],"OEV":["Modification (historique)","i"],"OEW":["Aucun défaut trouvé (historique)","i"],"OEX":["Causé par un client (historique)","i"],"OEY":["Causé par le service (historique)","i"],"OEZ":["Autre événement d'historique","i"],"OF":["Collecte d'argent","i"],"OFA":["Pièces vidées","i"],"OFB":["Billets vidés","i"],"OFC":["Données sans espèces transmises","i"],"OFD":["Tubes de monnaie vidés","i"],"OFV":["Modification (collecte)","i"],"OFW":["Aucun défaut trouvé (collecte)","i"],"OFX":["Causé par un client (collecte)","i"],"OFY":["Causé par le service (collecte)","i"],"OFZ":["Autre (collecte)","i"]};
const CODES_FAS: Record<string, string> = {"10":"Sonde de température intérieure défectueuse","11":"Sonde de l'évaporateur défectueuse","16":"Erreur de communication avec une carte","17":"Communication coupée pendant une vente (crédit pas encaissé)","18":"Communication coupée pendant une vente (crédit encaissé)","29":"Redémarrage d'une carte (périphérique)","30":"Sécurité frigo déclenchée","31":"Cellules photoélectriques en erreur après l'étalonnage","32":"Cellules photoélectriques en erreur pendant l'étalonnage","33":"Cellules photoélectriques débranchées pendant une vente","38":"Chariot de blocage de la cloison arrière : erreur à la hauteur de la sélection","39":"Chariot de blocage de la cloison arrière : erreur au début du cycle de vente","40":"Erreur de l'ascenseur","41":"Pas d'impulsions du codeur de l'ascenseur","42":"Surintensité du moteur de l'ascenseur","43":"Mauvais positionnement de l'ascenseur","44":"Délai de positionnement de l'ascenseur dépassé","45":"Ascenseur bloqué par un produit qui dépasse","46":"Mécanisme de verrouillage de la cloison arrière de l'ascenseur","47":"Trappe de prélèvement en erreur","48":"Fin de course haute atteinte","50":"Le lecteur sans espèces (MDB) ne répond pas","51":"Le lecteur de billets (MDB) ne répond pas","55":"Erreur du rendeur de monnaie","91":"Sélections hors service non rétablies","93":"Erreur de communication avec le dispositif de relevé des données","98":"Blocage inattendu du logiciel","01":"Moteur de spirale bloqué","02":"La spirale ne fait pas un tour complet","04":"Erreur générale d'un moteur de spirale","05":"Moteur de spirale débranché","09":"Micro-interrupteur ou câblage d'un moteur de spirale"};
const CODES_VUS: Record<string, { fas: string; sous: string }> = {"ECF_38":{"fas":"16","sous":"38"},"E45":{"fas":"45","sous":"54"},"EOA":{"fas":"10","sous":"38"}};
type Evenement = { cle: string; type: string; titre: string; texte: string };
type Lecture = { evs: Evenement[]; porte: boolean | null };

// Codes jamais notifiés : la porte a son propre suivi (alerte « porte restée ouverte 15 min »)
const SANS_NOTIF = new Set(["EGS", "EGT", "EGU"]);

function heureCourte(hhmm: string): string {
  const h = String(hhmm || "").replace(/\D/g, "");
  return h.length >= 4 ? " à " + h.slice(0, 2) + ":" + h.slice(2, 4) : "";
}

function libelle(code: string): [string, string] {
  if (CODES_EVA[code]) return CODES_EVA[code];
  const vu = CODES_VUS[code];
  if (vu && CODES_FAS[vu.fas]) return [CODES_FAS[vu.fas], "p"];
  const morceaux = code.split("_");
  const base = morceaux[0], suite = morceaux.slice(1).join("_");
  const fas = /^E(\d{2})$/.exec(base);
  if (fas && CODES_FAS[fas[1]]) return [CODES_FAS[fas[1]], "p"];
  const b = CODES_EVA[base];
  if (b) return [b[0] + (suite ? " (n° " + suite + ")" : ""), b[1]];
  const famille = CODES_EVA[code.slice(0, 2)];
  if (famille) return [famille[0] + " (" + code + ")", famille[1]];
  return ["Événement machine " + code, "s"];
}

// Lit un relevé EVA-DTS : événements à notifier + état de la porte (null = le relevé n'en dit rien)
function lireReleve(raw: string): Lecture {
  const evs: Evenement[] = [];
  // Porte : l'indicateur « actif » (EA2*EGS) est l'état du capteur au moment de la lecture : il passe d'abord (v5.39.8).
  // Sans lui (message envoyé par la machine), l'état = le plus récent (date + heure) de la DERNIÈRE ouverture (EGS) et de la
  // DERNIÈRE fermeture (EGT). Avant, les dates passaient d'abord : une porte refermée pendant que la machine était éteinte
  // (31/12/2026 : ouverte 01:39, coupure, EA2*EGS = 0 à 01:43, aucun « EGT » nouveau) restait affichée « ouverte ».
  let tS = "", tT = "", egsActif: boolean | null = null;
  const vus = new Set<string>();
  const datesEa1 = new Set<string>();
  // v5.25 : la même panne est souvent écrite deux fois au même moment : en code EVA-DTS (EA1 « E45 », « ECF_38 », « EOA »)
  // et en erreur FAS (MA5*ERROR 45/54, 16/38, 10/38). On retient « date|heure|n° FAS » des lignes EA1 pour ne notifier
  // qu'une fois. (Avant, seul « E45 » était reconnu : « ECF_38 » + « 16/38 » donnaient 2 notifications.)
  const fasDe = (code: string): string => { const vu = CODES_VUS[code]; if (vu) return vu.fas.padStart(2, "0"); const m = /^E(\d{2})/.exec(code); return m ? m[1] : ""; };
  const lignes = String(raw || "").split(/\r?\n/).map((l) => l.trim().split("*"));
  for (const f of lignes) {
    const seg = f[0], code = (f[1] || "").trim();
    if (seg === "EA1" && code) {
      if (code === "EGS") { const h = (f[2] || "") + (f[3] || ""); if (h > tS) tS = h; if (!tS) tS = "0"; }
      else if (code === "EGT") { const h = (f[2] || "") + (f[3] || ""); if (h > tT) tT = h; if (!tT) tT = "0"; }
      if (SANS_NOTIF.has(code)) continue;
      const [titre, grav] = libelle(code);
      if (grav === "i") continue;
      const cle = "EA1|" + code + "|" + (f[2] || "") + "|" + (f[3] || "");
      if (vus.has(cle)) continue;
      vus.add(cle);
      const nf = fasDe(code);
      if (nf) datesEa1.add((f[2] || "") + "|" + (f[3] || "") + "|" + nf);
      evs.push({ cle, type: grav === "p" ? "panne" : "alerte", titre, texte: "Code " + code + heureCourte(f[3]) });
    } else if (seg === "EA2" && code === "EGS") {
      let actif = (f[5] || "").trim();
      if (actif === "" && /^[01]$/.test((f[4] || "").trim())) actif = (f[4] || "").trim();
      if (actif === "1") egsActif = true;
      else if (actif === "0") egsActif = false;
    } else if (seg === "MA5" && code === "ERROR") {
      const n = (f[4] || "").trim(), sous = (f[5] || "").trim();
      if (!n) continue;
      if (datesEa1.has((f[2] || "") + "|" + (f[3] || "") + "|" + n.padStart(2, "0"))) continue;   // même panne déjà vue en EA1 (« E45 », « ECF_38 »…)
      const cle = "MA5|" + (f[2] || "") + "|" + (f[3] || "") + "|" + n + "|" + sous;
      if (vus.has(cle)) continue;
      vus.add(cle);
      const nn = n.padStart(2, "0");
      evs.push({ cle, type: "panne", titre: CODES_FAS[nn] || "Erreur machine " + n, texte: "Erreur " + n + (sous ? "/" + sous : "") + heureCourte(f[3]) });
    } else if (seg === "EA7") {
      const n = Number((f[1] || "").trim());
      if (!Number.isFinite(n) || n <= 0) continue;
      const cle = "EA7|" + n;
      if (vus.has(cle)) continue;
      vus.add(cle);
      evs.push({ cle, type: "coupure", titre: "Coupure de courant", texte: "La machine a redémarré après une coupure (" + n + " en tout)" });
    }
  }
  let porte: boolean | null = null;
  if (egsActif !== null) porte = egsActif;
  else if (tS || tT) porte = tS > tT ? true : tT > tS ? false : (tS ? false : null);
  // les erreurs « MA5 » sont souvent écrites AVANT la ligne EA1 du même moment : 2e passage
  return { evs: evs.filter((e) => { if (!e.cle.startsWith("MA5|")) return true; const p = e.cle.split("|"); return !datesEa1.has(p[1] + "|" + p[2] + "|" + p[3].padStart(2, "0")); }), porte };
}

// Une seule notification de téléphone pour plusieurs événements d'un coup
// v5.39 : longueur maximale du texte d'une notification (le service worker de l'appli, sw.js, coupe au même nombre)
const TEXTE_MAX = 1000;
function resume(liste: { titre: string; texte: string; type?: string }[]): { titre: string; texte: string } {
  if (liste.length === 1) return { titre: liste[0].titre, texte: liste[0].texte };
  // v5.39 : rien que des coupures de courant (ex. les anciennes, annoncées ensemble) : UNE notification qui les donne toutes, chacune
  // sur sa ligne avec sa date, ses heures et sa durée (et sa machine, s'il y en a plusieurs) ; la plus récente d'abord (la liste est
  // dans l'ordre d'arrivée), comme la cloche de l'appli ; trop longue : « … et N de plus », le détail de chacune est dans l'appli
  if (liste.every((x) => x.type === "coupure")) {
    const nom = (x: { titre: string }) => x.titre.replace(/ : coupure de courant$/i, "");     // (i : aussi « Coupure de courant », relevé EA7)
    const seul = new Set(liste.map(nom)).size === 1;
    const lignes = liste.map((x) => (seul ? "" : nom(x) + " — ") + x.texte).reverse();
    let texte = "", i = 0;
    for (; i < lignes.length; i++) {
      const t = (texte ? texte + "\n" : "") + lignes[i];
      if (texte && t.length + (i < lignes.length - 1 ? 40 : 0) > TEXTE_MAX) break;    // 40 : place pour « … et N de plus »
      texte = t;
    }
    if (i < lignes.length) texte += "\n… et " + (lignes.length - i) + " de plus (voir l'appli)";
    return { titre: (seul ? nom(liste[0]) + " : " : "Broodautomate : ") + liste.length + " coupures de courant", texte };
  }
  const textes = liste.slice(0, 3).map((x) => x.titre).join(" · ");
  return { titre: "Broodautomate : " + liste.length + " alertes", texte: textes + (liste.length > 3 ? " …" : "") };
}

// v5.36.0 : chaque appareil choisit les notifications qu'il veut. Catégorie d'un type de notification (les mêmes noms que les interrupteurs de l'appli)
const CATEGORIES: Record<string, string> = { panne: "alertes", alerte: "alertes", coupure: "alertes", porte: "porte", muet: "boitier", info: "boitier", stock: "stock", vente: "vente" };
const categorie = (type: string): string => CATEGORIES[type] || "alertes";
type Appareil = { token: string; appareil?: string | null; operateur?: boolean | null; prefs?: Record<string, unknown> | null };
// Cet appareil veut-il cette notification ? « false » dans ses réglages = coupée (sans réglage : tout arrive). Les ventes ne vont JAMAIS aux comptes opérateur.
function voulue(a: Appareil, type: string): boolean {
  if (type === "vente" && a.operateur) return false;
  const p = a.prefs;
  return !(p && typeof p === "object" && !Array.isArray(p) && p[categorie(type)] === false);
}

function b64url(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Jeton signé (RS256) demandé par Google pour envoyer des notifications Firebase
async function jwtGoogle(sa: { client_email: string; private_key: string }, maintenant: number): Promise<string> {
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const tete = enc({ alg: "RS256", typ: "JWT" });
  const corps = enc({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: maintenant, exp: maintenant + 3600 });
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const cle = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle, new TextEncoder().encode(tete + "." + corps)));
  return tete + "." + corps + "." + b64url(sig);
}
// ---------- v5.34.6 : notifications WEB (iPhone « ajouté à l'écran d'accueil », ordinateur) : Web Push, RFC 8291 + VAPID RFC 8292 ----------
function deB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
const cat = (...l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, octets: number): Promise<Uint8Array> {
  const cle = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, cle, octets * 8));
}
// Chiffre un message pour un abonnement web (corps « aes128gcm », un seul enregistrement : 4 Ko au plus, avertissement compris)
async function chiffrerWebPush(abo: { keys: { p256dh: string; auth: string } }, clair: Uint8Array): Promise<Uint8Array> {
  if (clair.length > 3500) throw new Error("message trop long");
  const ua = deB64url(abo.keys.p256dh), auth = deB64url(abo.keys.auth);
  if (ua.length !== 65 || auth.length < 16) throw new Error("abonnement invalide");
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaCle = await crypto.subtle.importKey("raw", ua as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaCle }, eph.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const txt = (s: string) => new TextEncoder().encode(s);
  const ikm = await hkdf(secret, auth, cat(txt("WebPush: info\0"), ua, asPub), 32);
  const cek = await hkdf(ikm, salt, txt("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, txt("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, aes, cat(clair, new Uint8Array([2])) as BufferSource));   // 2 = dernier (seul) enregistrement
  const entete = new Uint8Array(21); entete.set(salt, 0); new DataView(entete.buffer).setUint32(16, 4096); entete[20] = asPub.length;
  return cat(entete, asPub, chiffre);
}
// Clés VAPID (identité de CE serveur auprès d'Apple, Google, Mozilla) : paire ECDSA P-256 ; « pub » est la clé publique (65 octets, base64url), « priv » le JWK privé
async function nouvellesClesVapid(): Promise<{ pub: string; priv: JsonWebKey }> {
  const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { pub: b64url(new Uint8Array(await crypto.subtle.exportKey("raw", p.publicKey))), priv: await crypto.subtle.exportKey("jwk", p.privateKey) };
}
// En-tête « Authorization: vapid t=…, k=… » pour un service de notification (aud = son adresse, sans chemin)
async function enteteVapid(endpoint: string, cles: { pub: string; priv: JsonWebKey }, sujet: string, maintenant: number): Promise<string> {
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const corps = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: maintenant + 12 * 3600, sub: sujet });
  const cle = await crypto.subtle.importKey("jwk", cles.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, new TextEncoder().encode(corps)));
  return "vapid t=" + corps + "." + b64url(sig) + ", k=" + cles.pub;
}

// ---------- v5.39 : coupures de courant ----------
// La machine note ses coupures dans son journal (« MA5*POW OFF » / « MA5*POW ON », ses 10 dernières), mais son horloge peut être arrêtée
// (jusqu'au 30/12/2026 : toutes à la même date). L'heure vient donc du BOÎTIER : son dernier message avant, son redémarrage (« premier », « up »).
const POW_MAX = 10;
type Pow = { releve: boolean; partiel: boolean; lignes: boolean; n: number; sig: string; varie: boolean };
// releve : lecture de la machine par le boîtier (compteurs VA1) ; partiel : relevé allégé (boîtier v1.7) ; lignes : il contient des
// lignes de coupures ; n : nombre de « POW OFF » ; sig : empreinte de ces lignes (un relevé renvoyé à l'identique a la même) ;
// varie : ces coupures n'ont pas toutes la même heure (l'horloge de la machine marche : pile changée le 30/12/2026)
function lirePow(raw: string, role: unknown): Pow {
  const r = raw || "";
  const l = r.match(/MA5\*POW O(?:FF|N)[^\r\n]*/g) || [];
  let h = 2166136261;
  for (const ch of l.join("\n")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return { releve: !!r && role !== "machine" && /(^|\n)VA1\*/.test(r), partiel: r.indexOf("MA5*BOITIER*PARTIEL") >= 0,
    lignes: l.length > 0, n: l.filter((x) => x.startsWith("MA5*POW OFF")).length, sig: l.length ? h.toString(36) : "",
    varie: new Set(l.map((x) => x.trim())).size > 2 };
}
// Journal des coupures au dernier relevé qui le donnait : nombre de coupures et empreinte de leurs lignes (inconnus : null)
type Journal = { n: number | null; sig: string | null; varie?: boolean };
// Ce relevé montre-t-il une NOUVELLE coupure notée par la machine ? true / false / null (impossible à dire).
//   relevé allégé : les lignes des coupures n'y sont que si le journal a changé ; les mêmes lignes qu'avant = relevé renvoyé
//   (réponse perdue) : rien de nouveau. Relevé complet : on compare le nombre de coupures.
//   Journal plein (10) : une coupure de plus chasse la plus ancienne, le nombre ne change plus. Les LIGNES changent (v5.39.9), sauf
//   si les dix sont identiques (horloge arrêtée) : là seulement, impossible à dire.
function powNouvelle(p: Pow, av: Journal): boolean | null {
  if (!p.releve) return null;
  if (p.partiel) {
    if (p.lignes) return av.sig == null ? null : p.sig !== av.sig;     // rien à quoi comparer : impossible à dire
    return av.n != null && av.n >= POW_MAX && av.varie !== true ? null : false;
  }
  if (av.n == null) return null;
  if (p.n > av.n) return true;
  if (p.n < av.n) return null;                    // journal effacé ou réécrit : impossible à dire
  if (p.n < POW_MAX) return false;
  if (av.sig == null) return null;
  if (p.sig !== av.sig) return true;
  return p.varie ? false : null;
}
// Journal à retenir après ce message (pour le relevé suivant)
function powApres(p: Pow, av: Journal): Journal {
  if (!p.releve || (p.partiel && !p.lignes)) return av;
  return { n: p.n, sig: p.sig, varie: p.varie };
}
const BXL = new Intl.DateTimeFormat("fr-BE", { timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
function momentBxl(ms: number, secondes: boolean): { jour: string; heure: string } {
  const p: Record<string, string> = {};
  for (const x of BXL.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { jour: p.day + "/" + p.month, heure: p.hour + ":" + p.minute + (secondes ? ":" + p.second : "") };
}
// Fenêtre d'une coupure (heure belge) : à la seconde si elle fait moins d'1 h, sinon à la minute ; le début est arrondi vers le bas et la
// fin vers le haut : la vraie coupure est toujours DANS la fenêtre affichée, et la durée « au plus » est l'écart des heures affichées.
// Même règle dans l'appli (BA.UI.F.cutWin).
function fenetreCoupure(depuis: string, retour: string): { texte: string; duree: string } {
  const d0 = Date.parse(depuis), r0 = Date.parse(retour);
  const fen = (u: number) => { const a = Math.floor(d0 / u) * u; return { u, a, b: Math.max(a + u, Math.ceil(r0 / u) * u) }; };
  let w = fen(1000);
  if (w.b - w.a >= 3600000) w = fen(60000);
  const sec = w.u === 1000, ma = momentBxl(w.a, sec), mb = momentBxl(w.b, sec);
  const s = Math.round((w.b - w.a) / 1000), m = Math.floor(s / 60), p2 = (n: number) => String(n).padStart(2, "0");
  const duree = sec ? (m ? m + " min " + p2(s % 60) + " s" : s + " s") : Math.floor(m / 60) + " h " + p2(m % 60);
  const quand = ma.jour === mb.jour ? "Le " + ma.jour + " entre " + ma.heure + " et " + mb.heure : "Entre le " + ma.jour + " " + ma.heure + " et le " + mb.jour + " " + mb.heure;
  return { texte: quand + " (" + duree + " au plus)", duree };
}
type Coupure = { id?: number; depuis: string | null; retour: string; boitier: boolean | null; machine: boolean | null; precis?: boolean | null };
// Texte de la notification : la date, la fenêtre (début et fin) et la durée au plus, puis ce qui a été coupé.
// depuis = dernier message du boîtier avant ; retour = redémarrage du boîtier (courant revenu) ou relevé qui montre la coupure
function texteCoupure(c: Coupure): string {
  if (!c.depuis) { const f = momentBxl(Date.parse(c.retour), false); return "Le " + f.jour + " à " + f.heure + " : le boîtier a redémarré, coupure de courant probable."; }
  const w = fenetreCoupure(c.depuis, c.retour).texte;
  if (c.boitier === false) return w + " : machine coupée, boîtier resté allumé.";
  if (c.precis === false) return w + " : coupure notée par la machine.";
  if (c.machine === true) return w + " : boîtier et machine sans courant.";
  return w + " : le boîtier a redémarré, coupure de courant probable.";
}
// ==== FIN LOGIQUE PURE ====

// ---------- Notifications : table ba_notifications + téléphones (Firebase) ----------
const MUET_MS = 2 * 3600 * 1000;          // boîtier sans nouvelles depuis 2 h
async function porteNotifActive(): Promise<boolean> {
  try {
    // v5.34.5 : on lit SEULEMENT ce réglage (avant : toutes les données de l'appli, ~100 Ko, à chaque ouverture de porte ;
    // ce téléchargement compte dans les 5 Go gratuits par mois de Supabase)
    const { data } = await admin.from("ba_state").select("porte:data->settings->porteNotif").eq("id", "main").maybeSingle();
    return !!data && data.porte === true;
  } catch (_e) { return false; }
}
const PORTE_MS = 15 * 60 * 1000;          // porte encore ouverte après 15 min
const RETRY_MS = 6 * 3600 * 1000;         // on réessaie d'envoyer pendant 6 h

type CompteFirebase = { client_email: string; private_key: string; project_id: string };
function compteFirebase(): CompteFirebase | null {
  try {
    const o = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT") ?? "");
    if (o && o.client_email && o.private_key && o.project_id) return o;
  } catch (_e) { /* pas configuré */ }
  return null;
}
let acces: { t: string; fin: number } | null = null;
async function accesGoogle(sa: CompteFirebase): Promise<string> {
  if (acces && acces.fin > Date.now() + 60000) return acces.t;
  const jwt = await jwtGoogle(sa, Math.floor(Date.now() / 1000));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + jwt,
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("Google : " + JSON.stringify(j).slice(0, 200));
  acces = { t: j.access_token, fin: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return acces.t;
}

// v5.34.6 : clés VAPID de ce serveur. Elles se créent toutes seules la première fois et restent dans la table « ba_vapid »
// (jamais dans le code ni dans un secret à copier ; seule la clé PUBLIQUE sort, par la fonction SQL ba_vapid_public).
// Rend null si la table n'existe pas encore (commandes SQL « web-push.sql » pas faites) : les notifications web sont alors sautées.
const SUJET_VAPID = "https://lamrich226-cmd.github.io/broodautomate/";
async function clesVapid(): Promise<{ pub: string; priv: JsonWebKey } | null> {
  // erreur = table absente : on ne crée rien (pas de clés perdues) ; null = table là, mais pas encore de clés
  const lire = async (): Promise<{ pub: string; priv: JsonWebKey } | null | "erreur"> => {
    const { data, error } = await admin.from("ba_vapid").select("pub, priv").eq("id", 1).maybeSingle();
    if (error) return "erreur";
    if (!data || !data.pub || !data.priv) return null;
    try { return { pub: String(data.pub), priv: JSON.parse(String(data.priv)) as JsonWebKey }; } catch (_e) { return "erreur"; }
  };
  try {
    let l = await lire();
    if (l === "erreur") return null;
    if (l) return l;
    const n = await nouvellesClesVapid();
    const { error } = await admin.from("ba_vapid").upsert({ id: 1, pub: n.pub, priv: JSON.stringify(n.priv) }, { onConflict: "id", ignoreDuplicates: true });
    if (error) { console.error("ba_vapid", error.message); return null; }
    l = await lire();               // si deux appels ont créé des clés en même temps, la base n'en garde qu'une : on relit
    return l && l !== "erreur" ? l : null;
  } catch (e) { console.error("ba_vapid", e); return null; }
}

// Notification WEB (jeton = abonnement JSON donné par le navigateur). Rend true si au moins un appareil l'a reçue.
async function pousserWeb(abonnes: { token: string }[], titre: string, texte: string): Promise<boolean> {
  const cles = await clesVapid();
  if (!cles) return false;
  const base = { titre: titre.slice(0, 120), texte: texte.slice(0, TEXTE_MAX), vue: "alerts" };
  let ok = false;
  for (const { token } of abonnes) {
    // deno-lint-ignore no-explicit-any
    let abo: any;
    try { abo = JSON.parse(token); new URL(abo.endpoint); } catch (_e) { await admin.from("ba_push_tokens").delete().eq("token", token); continue; }
    // seulement les vrais services de notification (Apple, Google, Mozilla, Microsoft) : le serveur n'appelle jamais une autre adresse
    if (!/^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i.test(abo.endpoint)) { await admin.from("ba_push_tokens").delete().eq("token", token); continue; }
    try {
      // page où l'appareil s'est abonné (admin ou opérateur) : toucher la notification rouvre CETTE appli, pas l'autre
      const clair = new TextEncoder().encode(JSON.stringify(/^(index|operateur)\.html$/.test(abo.page || "") ? { ...base, page: abo.page } : base));
      const r = await fetch(abo.endpoint, {
        method: "POST",
        headers: { Authorization: await enteteVapid(abo.endpoint, cles, SUJET_VAPID, Math.floor(Date.now() / 1000)), "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
        body: (await chiffrerWebPush(abo, clair)) as BodyInit,
      });
      if (r.ok) { ok = true; continue; }
      if (r.status === 404 || r.status === 410) await admin.from("ba_push_tokens").delete().eq("token", token);   // abonnement supprimé (appli retirée, autorisation retirée)
      else console.error("Web push", r.status, (await r.text()).slice(0, 200));
    } catch (e) { console.error("Web push", e); }
  }
  return ok;
}

// Firebase (appli Android) : jetons « natifs »
async function pousserFirebase(tels: { token: string }[], titre: string, texte: string): Promise<boolean> {
  const sa = compteFirebase();
  if (!sa || !tels.length) return false;
  const t = await accesGoogle(sa);
  let ok = false;
  for (const { token } of tels) {
    const r = await fetch("https://fcm.googleapis.com/v1/projects/" + sa.project_id + "/messages:send", {
      method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token, notification: { title: titre, body: texte },
        android: { priority: "HIGH", notification: { channel_id: "alertes", sound: "default" } }, data: { vue: "alerts" } } }),
    });
    if (r.ok) { ok = true; continue; }
    const err = await r.text();
    if (r.status === 404 || /UNREGISTERED/.test(err)) await admin.from("ba_push_tokens").delete().eq("token", token);   // téléphone désinstallé
    else console.error("Firebase", r.status, err.slice(0, 300));
  }
  return ok;
}

// Appareils enregistrés (comptes admin ET opérateur, v5.34.7) avec leurs réglages (v5.36.0). Sans la colonne « prefs » (commandes SQL pas
// encore faites) : on les lit sans, et tout est activé.
async function lireAppareils(): Promise<Appareil[]> {
  let r = await admin.from("ba_push_tokens").select("token, appareil, operateur, prefs");
  if (r.error) r = await admin.from("ba_push_tokens").select("token, appareil, operateur");
  return (r.data || []) as Appareil[];
}
// Envoie un message à des appareils : téléphones Android (Firebase) et appareils web (iPhone, ordinateur). Rend true si au moins un l'a reçu.
async function pousser(tels: Appareil[], titre: string, texte: string): Promise<boolean> {
  const web = tels.filter((x) => /^web/.test(x.appareil || ""));
  const natifs = tels.filter((x) => !/^web/.test(x.appareil || ""));
  const a = await pousserFirebase(natifs, titre, texte);
  const b = await pousserWeb(web, titre, texte);
  return a || b;
}

// Envoie ce qui attend (moins de 6 h), en une seule notification par appareil si plusieurs. Chaque appareil ne reçoit que ce qu'il a choisi (v5.36.0).
async function envoyerEnAttente(): Promise<void> {
  const { data } = await admin.from("ba_notifications").select("id, titre, texte, type").is("envoye_at", null).eq("silencieux", false)
    .gt("cree_at", new Date(Date.now() - RETRY_MS).toISOString()).order("id").limit(20);
  if (!data || !data.length) return;
  const tels = await lireAppareils();
  if (!tels.length) return;
  // appareils qui reçoivent exactement la même liste : un seul envoi pour eux (cas courant : personne n'a changé ses réglages)
  const groupes = new Map<string, { liste: typeof data; tels: Appareil[] }>();
  const voulues = new Set<number>();
  for (const t of tels) {
    const liste = data.filter((n) => voulue(t, n.type));
    if (!liste.length) continue;
    liste.forEach((n) => voulues.add(n.id));
    const cle = liste.map((n) => n.id).join(",");
    const g = groupes.get(cle) || { liste, tels: [] };
    g.tels.push(t); groupes.set(cle, g);
  }
  const envoyes = new Set<number>();
  for (const g of groupes.values()) {
    const r = resume(g.liste);
    if (await pousser(g.tels, r.titre, r.texte)) g.liste.forEach((n) => envoyes.add(n.id));
  }
  // une notification que PERSONNE ne veut (tout le monde l'a coupée) n'attend pas : rien à envoyer
  data.forEach((n) => { if (!voulues.has(n.id)) envoyes.add(n.id); });
  if (envoyes.size) await admin.from("ba_notifications").update({ envoye_at: new Date().toISOString() }).in("id", [...envoyes]);
}

// deno-lint-ignore no-explicit-any
async function ajouter(lignes: any[]): Promise<number> {
  if (!lignes.length) return 0;
  const { data, error } = await admin.from("ba_notifications").upsert(lignes, { onConflict: "cle", ignoreDuplicates: true }).select("id");
  if (error) { console.error("ba_notifications", error.message); return 0; }
  return (data || []).length;
}

const nomDe = (d: { name?: string | null; machine_id?: string | null }) => (d.name || d.machine_id || "Boîtier").slice(0, 60);
const quand = (iso: string) => new Date(iso).toLocaleString("fr-BE", { timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Nouveaux événements d'un relevé. Au tout premier relevé d'un boîtier, l'ancien journal de la machine
// est seulement « noté comme vu » (silencieux) : pas de pluie de notifications pour de vieilles pannes.
// deno-lint-ignore no-explicit-any
async function notifierReleve(boitier: any, evs: Evenement[]): Promise<void> {
  if (!evs.length) return;
  const { count } = await admin.from("ba_notifications").select("id", { count: "exact", head: true }).eq("device_id", boitier.id);
  const premier = !count;
  const n = await ajouter(evs.map((e) => ({ cle: boitier.id + "|" + e.cle, device_id: boitier.id, machine_id: boitier.machine_id, type: e.type,
    titre: nomDe(boitier) + " : " + e.titre, texte: e.texte, silencieux: premier })));
  if (n && !premier) console.log("nouveaux événements", n);
}

// ---------- v5.39 : coupures de courant (table ba_coupures, voir supabase/v539.sql) ----------
// Jamais une raison de refuser l'envoi du boîtier : la moindre erreur (table pas encore créée…) est seulement notée dans les journaux.
const ATTENTE_MS = 30 * 60 * 1000;      // un redémarrage attend au plus 30 min le relevé qui suit (1 à 3 min d'habitude)
const isoDe = (ms: number) => new Date(ms).toISOString();
// Journal des coupures au dernier relevé gardé qui le donnait (la première fois, avant que l'état du boîtier le garde)
async function powConnu(deviceId: string): Promise<Journal> {
  try {
    const { data, error } = await admin.from("device_reports").select("raw, role").eq("device_id", deviceId).order("id", { ascending: false }).limit(50);
    if (!error) for (const r of data || []) {
      const p = lirePow(r.raw || "", r.role);
      if (p.releve && (p.lignes || !p.partiel)) return { n: p.n, sig: p.sig, varie: p.varie };
    }
  } catch (e) { console.error("coupures (journal)", e); }
  return { n: null, sig: null };
}
// Note la coupure que montre ce message ; renvoie celle à annoncer (décidée, et pas un simple redémarrage du boîtier seul), sinon null
//   1. premier message après un démarrage du boîtier (« premier ») : redémarrage noté ; depuis = son dernier message avant,
//      retour = son démarrage (heure − « up » secondes) ; la machine est vérifiée avec ce relevé ou le suivant ;
//   2. premier relevé après un redémarrage noté : la machine a-t-elle, elle aussi, noté une coupure ? (sinon : boîtier seul) ;
//   3. coupure notée par la machine sans redémarrage du boîtier : depuis = le message d'avant, retour = ce relevé.
// deno-lint-ignore no-explicit-any
async function suivreCoupures(boitier: any, b: any, p: Pow, av: Journal): Promise<Coupure | null> {
  try {
    const maintenant = Date.now();
    const nouvelle = powNouvelle(p, av);
    const total = p.releve && (p.lignes || !p.partiel) ? p.n : null;
    if (b.premier === true) {
      if (!boitier.last_seen) return null;                   // tout premier message de ce boîtier : rien avant
      const up = Number(b.up);
      const demarre = maintenant - (Number.isFinite(up) && up >= 0 && up < 30 * 86400 ? Math.round(up * 1000) : 0);
      // même démarrage déjà noté (message renvoyé après une réponse perdue : même heure de démarrage, à quelques secondes près ;
      // deux vrais démarrages sont toujours plus espacés : il faut environ 80 s au boîtier pour envoyer après un démarrage)
      const { data: deja, error: e0 } = await admin.from("ba_coupures").select("id").eq("device_id", boitier.id).eq("boitier", true)
        .gt("retour", isoDe(demarre - 20000)).lt("retour", isoDe(demarre + 20000)).limit(1);
      if (e0) { console.error("ba_coupures", e0.message); return null; }
      if (deja && deja.length) return null;
      const c = { device_id: boitier.id, machine_id: boitier.machine_id, depuis: boitier.last_seen, retour: isoDe(demarre), vu_at: isoDe(maintenant),
        boitier: true, machine: p.releve ? nouvelle : null, verifie: p.releve, total, precis: true };
      const { data: d1, error } = await admin.from("ba_coupures").insert(c).select("id");
      if (error) { console.error("ba_coupures", error.message); return null; }
      return c.verifie && c.machine === true ? { ...c, id: idDe(d1) } : null;       // v5.39.2 : seulement si la machine a, elle aussi, noté la coupure
    }
    if (!p.releve) return null;
    const { data: attente, error: e1 } = await admin.from("ba_coupures").select("id, depuis, retour, boitier, precis")
      .eq("device_id", boitier.id).eq("verifie", false).gt("vu_at", isoDe(maintenant - ATTENTE_MS)).order("id", { ascending: false }).limit(1);
    if (e1) { console.error("ba_coupures", e1.message); return null; }
    if (attente && attente.length) {
      const a = attente[0];
      const { error } = await admin.from("ba_coupures").update({ verifie: true, machine: nouvelle, total }).eq("id", a.id);
      if (error) { console.error("ba_coupures", error.message); return null; }
      return nouvelle === true ? { id: a.id, depuis: a.depuis, retour: a.retour, boitier: a.boitier, machine: nouvelle, precis: a.precis } : null;
    }
    if (nouvelle !== true) return null;
    const c = { device_id: boitier.id, machine_id: boitier.machine_id, depuis: boitier.last_seen || null, retour: isoDe(maintenant), vu_at: isoDe(maintenant),
      boitier: false, machine: true, verifie: true, total, precis: true };
    const { data: d2, error } = await admin.from("ba_coupures").insert(c).select("id");
    if (error) { console.error("ba_coupures", error.message); return null; }
    return { ...c, id: idDe(d2) };
  } catch (e) { console.error("coupures", e); return null; }
}
// deno-lint-ignore no-explicit-any
const idDe = (d: any): number | undefined => (Array.isArray(d) && d[0] && Number.isFinite(Number(d[0].id)) ? Number(d[0].id) : undefined);
// Annonce une coupure : une notification « coupure » (sa clé, la machine et l'heure du retour, la rend unique : jamais deux fois la même),
// puis la coupure est notée « annoncée » (notifie_at). Si l'annonce échoue, elle reste à annoncer : la veille la reprend.
// deno-lint-ignore no-explicit-any
async function notifierCoupure(boitier: any, c: Coupure): Promise<void> {
  const t = Date.parse(c.retour);
  const { error } = await admin.from("ba_notifications").upsert([{ cle: "coupure|" + boitier.id + "|" + (Number.isFinite(t) ? isoDe(t) : c.retour),
    device_id: boitier.id, machine_id: boitier.machine_id, type: "coupure", titre: nomDe(boitier) + " : coupure de courant", texte: texteCoupure(c) }],
    { onConflict: "cle", ignoreDuplicates: true });
  if (error) { console.error("ba_notifications", error.message); return; }
  if (c.id == null) return;
  const { error: e2 } = await admin.from("ba_coupures").update({ notifie_at: new Date().toISOString() }).eq("id", c.id);
  if (e2) console.error("ba_coupures (annoncée)", e2.message);
}
// Veille : redémarrage du boîtier toujours sans relevé après 30 min (la machine ne répond pas ?) → noté « vérifié » SANS notification
// (v5.39.2 : un redémarrage du boîtier seul ne prévient plus ; il reste dans l'historique, liste Boîtiers 4G). La machine reste « inconnue » (null).
async function coupuresEnAttente(): Promise<void> {
  try {
    const { data, error } = await admin.from("ba_coupures").select("id").eq("verifie", false)
      .lt("vu_at", isoDe(Date.now() - ATTENTE_MS)).limit(20);
    if (error) return;                                       // table pas encore créée (v539.sql)
    for (const c of data || []) {
      const { error: e2 } = await admin.from("ba_coupures").update({ verifie: true, notifie_at: new Date().toISOString() }).eq("id", c.id);
      if (e2) console.error("ba_coupures (en attente)", e2.message);
    }
  } catch (e) { console.error("coupures en attente", e); }
}
// Veille : coupures décidées mais pas encore annoncées (les anciennes, notées avant la mise en place, une coupure ajoutée à la main,
// une annonce qui a échoué) → annoncées, la plus ancienne d'abord. Seulement si la machine a aussi noté la coupure (machine = oui) :
// jamais un redémarrage du boîtier SEUL (machine = non) ni inconnu (v5.39.2).
// Toutes celles d'une même veille partent ensemble : UNE notification sur le téléphone, qui les donne toutes (voir « resume »).
async function coupuresAAnnoncer(): Promise<void> {
  try {
    const { data, error } = await admin.from("ba_coupures").select("id, device_id, machine_id, depuis, retour, boitier, machine, precis")
      .eq("verifie", true).is("notifie_at", null).eq("machine", true).order("retour").limit(20);
    if (error) return;                                       // table ou colonne « notifie_at » pas encore créée (v539.sql)
    // deno-lint-ignore no-explicit-any
    const boitiers = new Map<string, any>();
    for (const c of data || []) {
      if (!boitiers.has(c.device_id)) {
        const { data: d } = await admin.from("devices").select("id, name, machine_id").eq("id", c.device_id).maybeSingle();
        boitiers.set(c.device_id, d || { id: c.device_id, name: null, machine_id: c.machine_id });
      }
      await notifierCoupure(boitiers.get(c.device_id), c);
    }
  } catch (e) { console.error("coupures à annoncer", e); }
}

// v5.39.1 : le BOÎTIER redémarre trop souvent tout seul (la machine n'a pas été coupée) : REDEM_N redémarrages en 24 h → UNE alerte
// (type « info », catégorie « boîtier » des réglages). Un redémarrage isolé reste seulement dans l'historique (liste Boîtiers 4G).
// La clé de l'alerte est l'heure du plus ancien redémarrage des dernières 24 h : tant qu'il compte, pas de 2e alerte pour la même série.
// v5.39.2 : alerte COUPÉE à la demande d'Amor (« le redémarrage du boîtier ne fait aucune alerte ») ; tout reste dans l'historique. Remettre true pour la rétablir.
const ALERTE_REDEMARRAGES = false;
const REDEM_N = 3, REDEM_MS = 24 * 3600 * 1000;
function alerteRedemarrages(retours: string[], maintenant: number): { cle: string; texte: string } | null {
  const l = retours.map((r) => Date.parse(r)).filter((t) => Number.isFinite(t) && t > maintenant - REDEM_MS && t <= maintenant + 60000).sort((a, b) => a - b);
  if (l.length < REDEM_N) return null;
  const dernieres = l.slice(-6).map((t) => quand(isoDe(t)).replace(",", ""));
  return { cle: isoDe(l[0]), texte: l.length + " redémarrages du boîtier en 24 h, sans coupure de la machine (" + dernieres.join(", ") + (l.length > 6 ? ", …" : "") + "). Alimentation du boîtier, signal 4G ou antenne ?" };
}
// Veille : cherche les boîtiers qui redémarrent seuls (lignes ba_coupures « machine = non », déjà vérifiées) et note l'alerte (envoyée avec les autres)
async function redemarragesRepetes(): Promise<void> {
  try {
    const maintenant = Date.now();
    const { data, error } = await admin.from("ba_coupures").select("device_id, machine_id, retour").eq("machine", false).eq("verifie", true)
      .gt("retour", isoDe(maintenant - REDEM_MS)).order("retour").limit(200);
    if (error || !data || !data.length) return;
    const parBoitier = new Map<string, { machine_id: string | null; retours: string[] }>();
    for (const c of data) {
      const g = parBoitier.get(c.device_id) || { machine_id: c.machine_id as string | null, retours: [] as string[] };
      g.retours.push(c.retour); parBoitier.set(c.device_id, g);
    }
    // deno-lint-ignore no-explicit-any
    const lignes: any[] = [];
    for (const [id, g] of parBoitier) {
      const a = alerteRedemarrages(g.retours, maintenant);
      if (!a) continue;
      const { data: d } = await admin.from("devices").select("id, name, machine_id").eq("id", id).maybeSingle();
      const b = d || { id, name: null, machine_id: g.machine_id };
      lignes.push({ cle: "redem|" + id + "|" + a.cle, device_id: id, machine_id: b.machine_id, type: "info", titre: nomDe(b) + " : le boîtier redémarre souvent", texte: a.texte });
    }
    await ajouter(lignes);
  } catch (e) { console.error("redémarrages répétés", e); }
}

// v5.36.0 : calcul des ventes et des ruptures de pain (ventes.ts + lecteur de relevés). Chargé À PART et seulement quand il sert : s'il manque
// (fichiers pas déployés avec index.ts), la fonction marche comme avant. Jamais une raison de refuser l'envoi d'un boîtier.
let ventesMod: Promise<typeof import("./ventes.ts") | null> | null = null;
const chargerVentes = () => ventesMod ??= import("./ventes.ts").catch((e) => { console.error("ventes.ts", String(e).slice(0, 200)); return null; });

// Ventes et ruptures de pain d'un relevé de lecture du boîtier → notifications « vente » (admin seulement) et « stock ».
// Détails et prudence : ventes.ts. Le stock vient des données de l'appli (fonction SQL ba_stock_machine : UNE machine, pas tout).
// deno-lint-ignore no-explicit-any
async function notifierVentes(boitier: any, rid: number, raw: string): Promise<void> {
  const V = await chargerVentes();
  if (!V) return;
  const n = V.releveComplet(raw);
  if (!n) return;
  // les 48 relevés d'avant (≈ 2 jours au rythme d'un relevé par heure) : seulement numéro, rôle et heure ; le contenu de 2 d'entre eux au plus
  let l = await admin.from("device_reports").select("id, role, received_at").eq("machine_id", boitier.machine_id).lt("id", rid).order("id", { ascending: false }).limit(48);
  if (l.error) l = await admin.from("device_reports").select("id, received_at").eq("machine_id", boitier.machine_id).lt("id", rid).order("id", { ascending: false }).limit(48);
  const liste = (l.data || []) as { id: number; role?: string | null; received_at?: string | null }[];
  // stock de la machine (null si la commande SQL n'est pas faite : les ventes partent quand même, avec « sélection N » à la place du pain)
  const ex = (await admin.rpc("ba_stock_machine", { mid: boitier.machine_id })).data;
  const etat = ex && Array.isArray(ex.sels) ? {
    num: Number(ex.num), g4: ex.g4 && typeof ex.g4 === "object" ? ex.g4 : null,
    sels: ex.sels.map((x: { n: unknown; type: unknown; qty: unknown }) => ({ n: Number(x.n), type: typeof x.type === "string" && x.type ? x.type : null, qty: Number(x.qty) || 0 })),
    ouverte: ex.ouverte === true, tmod: ex.tmod == null ? null : Number(ex.tmod),
    noms: ex.noms && typeof ex.noms === "object" && !Array.isArray(ex.noms) ? ex.noms : null,     // noms des pains ajoutés dans l'appli
  } : null;
  // relevé par câble ou clé USB depuis le relevé compté par l'appli ? (le stock de l'appli en tient compte, pas ce calcul)
  let autres = false;
  if (etat && etat.g4 && typeof etat.g4.at === "number") {
    const a = await admin.from("audits").select("source").eq("machine_id", boitier.machine_id).gt("imported_at", new Date(etat.g4.at).toISOString()).limit(10);
    autres = !a.error && (a.data || []).some((x: { source?: string }) => x.source !== "4g");
  }
  const plan = V.reperer(liste, etat, autres, rid);
  const ids = [...new Set([plan.pId, plan.eId].filter((x): x is number => !!x && x !== rid))];
  const lus = ids.length ? (await admin.from("device_reports").select("id, raw").in("id", ids)).data || [] : [];
  const lire = (id: number | null) => { const r = lus.find((x: { id: number }) => x.id === id); return r ? V.releveComplet(String(r.raw)) : null; };
  const res = V.calculer(n, lire(plan.pId), plan.eId === rid ? n : lire(plan.eId), etat);
  const nom = nomDe(boitier);
  // deno-lint-ignore no-explicit-any
  const lignes: any[] = [];
  const base = { device_id: boitier.id, machine_id: boitier.machine_id };
  // la rupture d'abord : c'est elle qui fait le titre de la notification quand une vente en provoque une
  for (const r of res.ruptures) { const t = V.texteRupture(r, etat && etat.noms); lignes.push({ ...base, cle: "stock|" + boitier.id + "|" + (r.type || "machine") + "|" + rid, type: "stock", titre: nom + " : " + t.titre, texte: t.texte }); }
  if (res.vente) { const t = V.texteVente(res.vente, etat && etat.noms); lignes.push({ ...base, cle: "vente|" + boitier.id + "|" + rid, type: "vente", titre: nom + " : " + t.titre, texte: t.texte }); }
  if (lignes.length) console.log("ventes / ruptures", lignes.length);
  else if (res.raison && res.raison !== "aucune vente") console.log("ventes : rien envoyé (" + res.raison + ")");
  await ajouter(lignes);
}

// Toutes les 15 min (pg_cron) : boîtiers muets, portes restées ouvertes, envois en retard
async function veille(): Promise<void> {
  const maintenant = Date.now();
  await clesVapid();          // v5.34.6 : les clés des notifications web se créent ici (au plus 15 min après la mise en place)
  const { data: boitiers } = await admin.from("devices").select("id, name, machine_id, last_seen, info");
  // deno-lint-ignore no-explicit-any
  const lignes: any[] = [];
  for (const d of boitiers || []) {
    const vu = d.last_seen ? Date.parse(d.last_seen) : 0;
    if (vu && maintenant - vu > MUET_MS && maintenant - vu < 7 * 86400000)
      lignes.push({ cle: "muet|" + d.id + "|" + d.last_seen, device_id: d.id, machine_id: d.machine_id, type: "muet",
        titre: nomDe(d) + " : boîtier muet", texte: "Aucune nouvelle depuis le " + quand(d.last_seen) + " (courant, 4G ou antenne ?)" });
    const p = d.info && d.info.porte;
    if (p && p.ouverte && !p.alerte && p.depuis && maintenant - Date.parse(p.depuis) > PORTE_MS) {
      lignes.push({ cle: "porte|" + d.id + "|" + p.depuis, device_id: d.id, machine_id: d.machine_id, type: "porte",
        titre: nomDe(d) + " : porte ouverte depuis plus de 15 min", texte: "Ouverte depuis le " + quand(p.depuis) });
      await admin.from("devices").update({ info: Object.assign({}, d.info, { porte: Object.assign({}, p, { alerte: true }) }) }).eq("id", d.id);
    }
  }
  await ajouter(lignes);
  await coupuresEnAttente();  // v5.39
  await coupuresAAnnoncer();  // v5.39 : les coupures pas encore annoncées (les anciennes comprises)
  if (ALERTE_REDEMARRAGES) await redemarragesRepetes(); // v5.39.1 : le boîtier redémarre seul 3 fois en 24 h → une alerte (coupée en v5.39.2)
  await envoyerEnAttente();
}

// comparaison à durée constante (ne révèle pas à partir de quel caractère un faux secret se trompe)
function egal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req: Request) => {
  const t = Math.floor(Date.now() / 1000);
  if (req.method !== "POST") return reponse({ ok: false, error: "POST seulement", t }, 405);
  const brut = await req.text();
  if (brut.length > 200000) return reponse({ ok: false, error: "envoi trop gros", t }, 413);
  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = JSON.parse(brut); } catch (_e) { return reponse({ ok: false, error: "JSON invalide", t }, 400); }
  if (b && b.veille) {                                   // appel de la tâche pg_cron (pas de clé : ne fait que vérifier et envoyer)
    try { await veille(); } catch (e) { console.error("veille", e); return reponse({ ok: false, error: String(e).slice(0, 200), t }, 500); }
    return reponse({ ok: true, t });
  }
  // v5.28 : envoi par UDP. La fonction « ingest-udp » (webhook 1NCE) recolle les morceaux puis transmet ICI le même message,
  // sans la clé du boîtier mais avec le n° de carte (iccid) et le secret partagé INGEST_UDP_SECRET dans l'en-tête « x-ba-udp ».
  const secretUdp = Deno.env.get("INGEST_UDP_SECRET") ?? "";
  const parUdp = !!b && typeof b.iccid === "string" && /^\d{18,20}$/.test(b.iccid);
  if (parUdp && !(secretUdp.length >= 16 && egal(req.headers.get("x-ba-udp") || "", secretUdp))) return reponse({ ok: false, error: "secret UDP refusé", t }, 401);
  if (!parUdp && (!b || typeof b.k !== "string" || b.k.length < 16 || b.k.length > 128)) return reponse({ ok: false, error: "clé absente", t }, 401);

  const rech = parUdp ? admin.from("devices").select("id, machine_id, name, last_seen, info").eq("iccid", b.iccid)
                      : admin.from("devices").select("id, machine_id, name, last_seen, info").eq("key_hash", await sha256(b.k));
  const { data: boitier, error: e1 } = await rech.maybeSingle();
  if (e1) return reponse({ ok: false, error: "base de données : " + e1.message, t }, 500);
  if (!boitier) return reponse({ ok: false, error: parUdp ? "carte inconnue" : "clé inconnue", t }, 401);

  let raw = "";
  if (typeof b.raw === "string" && b.raw.length > 0) {
    raw = b.raw.replace(/\u0000/g, "?");
    // un relevé EVA-DTS complet commence par DXS et contient DXE
    if (!/^\s*DXS/.test(raw) || raw.indexOf("DXE") < 0) return reponse({ ok: false, error: "relevé incomplet", t }, 400);
  }
  let lecture: Lecture = { evs: [], porte: null };
  try { if (raw) lecture = lireReleve(raw); } catch (e) { console.error("lecture", e); }

  // porte : on garde l'état d'avant si le relevé n'en parle pas
  const avant = (boitier.info && boitier.info.porte) || null;
  let porte = avant;
  if (lecture.porte === true && !(avant && avant.ouverte)) porte = { ouverte: true, depuis: new Date().toISOString(), alerte: false };
  else if (lecture.porte === false) porte = { ouverte: false, depuis: new Date().toISOString(), alerte: false };

  // v5.39 : journal des coupures de la machine, gardé dans l'état du boîtier : « pw » = nombre de coupures, « pws » = empreinte de
  // leurs lignes, « pwv » = pas toutes à la même heure (v5.39.9), au dernier relevé qui les donnait
  const pow = lirePow(raw, b.role);
  const bi = boitier.info || {};
  let journal: Journal = { n: typeof bi.pw === "number" ? bi.pw : null, sig: typeof bi.pws === "string" ? bi.pws : null, varie: bi.pwv === true };
  // pas encore connu (1er relevé après la mise à jour) : repris des relevés gardés ; une recherche sans résultat n'est refaite
  // qu'après 6 h (pwq), pour ne pas relire 50 relevés à chaque envoi
  let pwq: string | null = typeof bi.pwq === "string" ? bi.pwq : null;
  if (journal.sig == null && pow.releve && !(pwq && Date.now() - Date.parse(pwq) < 6 * 3600 * 1000)) {
    const j = await powConnu(boitier.id);
    if (j.sig != null) { journal = j; pwq = null; } else pwq = new Date().toISOString();
  }
  const journalApres = powApres(pow, journal);
  // Boîtier v1.9 : « diag » = derniers messages échangés avant la panne, envoyés une fois : gardés jusqu'à la panne suivante.
  const diagNouveau = typeof b.diag === "string" && b.diag ? texte(b.diag, 1200) : null;
  const diag = diagNouveau ?? (typeof bi.diag === "string" ? bi.diag : null);
  const diagAt = diagNouveau ? new Date().toISOString() : (typeof bi.diagAt === "string" ? bi.diagAt : null);
  // Boîtier v2.0 : « majr » = résultat de la dernière tentative de mise à jour OTA, envoyé une fois ; gardé jusqu'à la suivante.
  const majrNouveau = typeof b.majr === "string" && b.majr ? texte(b.majr, 240) : null;
  const majr = majrNouveau ?? (typeof bi.majr === "string" ? bi.majr : null);
  const majrAt = majrNouveau ? new Date().toISOString() : (typeof bi.majrAt === "string" ? bi.majrAt : null);
  const info = {
    fw: texte(b.fw, 20), mode: nombre(b.mode), seq: nombre(b.seq), up: nombre(b.up), rssi: nombre(b.rssi),
    op: texte(b.op, 40), st: texte(b.st, 240), stok: b.stok === true, lok: nombre(b.lok),
    hb: nombre(b.hb), rd: nombre(b.rd), lu: nombre(b.lu), ko: nombre(b.ko), premier: b.premier === true, ec: nombre(b.ec), porte,
    pw: journalApres.n, pws: journalApres.sig, pwv: journalApres.varie === true, pwq: journalApres.sig == null ? pwq : null,
    ...(diag ? { diag, diagAt } : {}), ...(b.ram != null ? { ram: nombre(b.ram), ramin: nombre(b.ramin), rambl: nombre(b.rambl) } : {}),
    ...(b.secours === true ? { secours: true } : {}),
    ...(majr ? { majr, majrAt } : {}),
  };
  const { error: e2 } = await admin.from("devices").update({ last_seen: new Date().toISOString(), info }).eq("id", boitier.id);
  if (e2) return reponse({ ok: false, error: "mise à jour : " + e2.message, t }, 500);

  let rid = 0;                                           // numéro du relevé gardé (v5.36.0 : pour les ventes et les ruptures)
  if (raw) {
    const ligne: Record<string, unknown> = { device_id: boitier.id, machine_id: boitier.machine_id, raw, role: b.role === "machine" ? "machine" : "boitier" };
    let { data: d3, error: e3 } = await admin.from("device_reports").insert(ligne).select("id");
    if (e3 && /role/i.test(e3.message)) {               // table créée avant la colonne « role »
      delete ligne.role;
      ({ data: d3, error: e3 } = await admin.from("device_reports").insert(ligne).select("id"));
    }
    if (e3) return reponse({ ok: false, error: "enregistrement : " + e3.message, t }, 500);
    rid = Number(d3 && d3[0] && d3[0].id) || 0;
  }
  // v5.39 : coupure de courant notée AVANT de répondre (le message suivant du boîtier la trouve donc toujours) ; ne refuse jamais l'envoi
  const coupure = await suivreCoupures(boitier, b, pow, journal);

  // Notifications : jamais une raison de refuser l'envoi du boîtier (si la table n'existe pas encore, on continue).
  // v5.38 : elles partent APRÈS la réponse au boîtier (EdgeRuntime.waitUntil) : le boîtier n'attend plus les services de
  // notification (Google, Apple) ; sans EdgeRuntime (essais), comme avant.
  const notifications = async () => {
  try {
    await notifierReleve(boitier, lecture.evs);
    if (coupure) await notifierCoupure(boitier, coupure);      // v5.39
    // v5.36.0 : ventes et ruptures de pain (seulement les lectures complètes du boîtier, pas les envois partiels de la machine)
    if (raw && rid && b.role !== "machine") { try { await notifierVentes(boitier, rid, raw); } catch (e) { console.error("ventes", e); } }
    // v5.13 : notification tout de suite à l'ouverture de la porte, seulement si l'admin l'a activée (réglage « porteNotif », éteint par défaut)
    if (lecture.porte === true && !(avant && avant.ouverte) && await porteNotifActive())
      await ajouter([{ cle: "porte-ouverte|" + boitier.id + "|" + (porte ? porte.depuis : ""), device_id: boitier.id, machine_id: boitier.machine_id, type: "porte",
        titre: nomDe(boitier) + " : porte ouverte", texte: "Ouverte à " + quand(porte ? porte.depuis : new Date().toISOString()) }]);
    if (avant && avant.ouverte && avant.alerte && porte && !porte.ouverte)
      await ajouter([{ cle: "porte-fermee|" + boitier.id + "|" + avant.depuis, device_id: boitier.id, machine_id: boitier.machine_id, type: "info",
        titre: nomDe(boitier) + " : porte refermée", texte: "Elle était ouverte depuis le " + quand(avant.depuis) }]);
    const vu = boitier.last_seen ? Date.parse(boitier.last_seen) : 0;
    if (vu && Date.now() - vu > MUET_MS) {
      const { count } = await admin.from("ba_notifications").select("id", { count: "exact", head: true }).eq("cle", "muet|" + boitier.id + "|" + boitier.last_seen);
      if (count) await ajouter([{ cle: "retour|" + boitier.id + "|" + boitier.last_seen, device_id: boitier.id, machine_id: boitier.machine_id, type: "info",
        titre: nomDe(boitier) + " : boîtier de nouveau en ligne", texte: "Muet depuis le " + quand(boitier.last_seen) }]);
    }
    await envoyerEnAttente();
  } catch (e) { console.error("notifications", e); }
  };
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime;
  if (er && typeof er.waitUntil === "function") er.waitUntil(notifications());
  else await notifications();
  return reponse({ ok: true, t });
});
