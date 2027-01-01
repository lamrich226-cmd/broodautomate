// ============================================================
// BROODAUTOMATE — Mise à jour du boîtier à distance (OTA, par la 4G)
// v1.8. Le serveur propose une version (champs « majv/maju/majmd5/majn » dans sa réponse).
// Si elle diffère de la nôtre : on télécharge le programme, on VÉRIFIE son empreinte MD5, et seulement si tout
// colle on bascule dessus. SÉCURITÉ ANTI-BRIQUE :
//   • Un téléchargement abîmé → l'empreinte MD5 ne colle pas → rien n'est installé (l'ancien programme reste).
//   • Un nouveau programme qui démarre mais n'arrive pas à parler au serveur (ou redémarre en boucle) → RETOUR
//     automatique à l'ancien programme (il est toujours là, dans l'autre moitié de la mémoire).
// À confirmer sur un VRAI boîtier : le format exact de « +HTTPREAD » du modem (voir modem.h::telecharger).
// ============================================================
#pragma once
#include <Arduino.h>
#include <string>
#include <Update.h>
#include <Preferences.h>
#include "esp_ota_ops.h"
#include "config.h"
#include "envoi.h"
#include "modem.h"

namespace ba {
namespace maj {

static std::string dernierResultat;      // "" = rien à signaler ; sinon message d'erreur, envoyé à l'appli (champ « majr »)
static bool enProbation = false;         // on vient de démarrer un NOUVEAU programme, pas encore confirmé
static uint32_t probationDepuis = 0;

// Update.write exige une fonction libre (pas de lambda capturante) : on la passe à modem.telecharger().
inline bool ecrireOta(const uint8_t* b, size_t n) { return Update.write((uint8_t*)b, n) == n; }

// Revenir à l'ancien programme (l'autre moitié de la mémoire) et redémarrer.
inline void revenirEnArriere(const char* pourquoi) {
  const esp_partition_t* ancien = esp_ota_get_next_update_partition(NULL);   // après un OTA, « la suivante » est l'ancienne
  Preferences p; if (p.begin("broodauto", false)) { p.putBool("maj_att", false); p.end(); }
  if (ancien && esp_ota_set_boot_partition(ancien) == ESP_OK) {
    Serial.printf("[MAJ] ✖ %s : RETOUR à l'ancien programme.\n", pourquoi);
    delay(800); ESP.restart();
  } else Serial.printf("[MAJ] ✖ %s, mais le retour arrière a échoué.\n", pourquoi);
}

// Télécharger + vérifier + basculer. Rien n'est installé tant que l'empreinte MD5 n'est pas bonne.
inline void appliquer(Modem& modem, const std::string& version, const std::string& url, const std::string& md5, long taille) {
  Serial.printf("[MAJ] Version %s proposée (%ld octets). Téléchargement par la 4G…\n", version.c_str(), taille);
  if (taille <= 0) { dernierResultat = "taille inconnue"; return; }
  if (!Update.begin((size_t)taille)) { dernierResultat = std::string("pas assez de place : ") + Update.errorString(); Serial.println(String("[MAJ] ✖ ") + dernierResultat.c_str()); return; }
  if (md5.size() != 32) { Update.abort(); dernierResultat = "empreinte MD5 absente : rien installé"; return; }   // v1.9 : jamais sans empreinte
  Update.setMD5(md5.c_str());                           // l'empreinte est vérifiée toute seule à la fin
  long lu = 0;
  if (!modem.telecharger(url.c_str(), taille, ecrireOta, &lu)) {
    Update.abort();
    dernierResultat = std::string("téléchargement : ") + modem.derniereErreur.c_str() + " (" + std::to_string(lu) + "/" + std::to_string(taille) + ")";
    Serial.println(String("[MAJ] ✖ ") + dernierResultat.c_str()); return;
  }
  if (!Update.end(true)) {                                                    // vérifie taille + empreinte MD5 ; true = bascule au prochain démarrage
    dernierResultat = std::string("vérification : ") + Update.errorString();
    Serial.println(String("[MAJ] ✖ ") + dernierResultat.c_str() + " (empreinte MD5 ?)"); return;
  }
  // v2.0 (sécurité retour arrière) : la probation DOIT être enregistrée et relue AVANT de démarrer sur la
  // nouvelle version. Sinon, un nouveau programme fautif démarrerait sans filet (auDemarrage ne le surveillerait
  // pas). Si la NVS refuse, on ANNULE la bascule et on reste sur l'ancien programme.
  bool probationOk = false;
  { Preferences p;
    if (p.begin("broodauto", false)) {
      p.putString("maj_v", version.c_str()); p.putUInt("maj_essais", 0); p.putBool("maj_att", true);
      probationOk = p.getBool("maj_att", false);     // relecture de confirmation
      p.end();
    } }
  if (!probationOk) {
    const esp_partition_t* actuel = esp_ota_get_running_partition();
    if (actuel) esp_ota_set_boot_partition(actuel);  // annule la bascule : le prochain démarrage reste l'ancien programme
    dernierResultat = "filet de retour arrière non enregistré : mise à jour annulée (ancien programme gardé)";
    Serial.println(String("[MAJ] ✖ ") + dernierResultat.c_str());
    return;                                          // pas de redémarrage : on continue sur l'ancien
  }
  dernierResultat = "";
  Serial.println(F("[MAJ] ✔ Programme vérifié et installé. Redémarrage sur la nouvelle version…"));
  delay(800); ESP.restart();
}

// Lue dans la réponse du serveur. versionActuelle = FW_VERSION (passée par l'appelant pour ne pas dépendre de l'ordre des #define).
inline void verifier(const std::string& rep, Modem& modem, const char* versionActuelle) {
  std::string v, u, m; uint32_t taille = 0;
  if (!envoi::lireTexte(rep, "majv", v) || v.empty() || v == versionActuelle) return;   // rien de neuf
  if (!envoi::lireTexte(rep, "maju", u, 300) || u.compare(0, 8, "https://") != 0) { dernierResultat = "URL de mise à jour absente ou non https"; return; }
  envoi::lireTexte(rep, "majmd5", m, 40);
  envoi::lireNombre(rep, "majn", taille);
  appliquer(modem, v, u, m, (long)taille);
}

// Au démarrage du boîtier (dans setup, tôt). Compte les démarrages d'un nouveau programme pas encore confirmé ;
// s'il redémarre en boucle sans se confirmer, revient tout seul à l'ancien.
inline void auDemarrage() {
  Preferences p;
  if (!p.begin("broodauto", false)) return;
  if (p.getBool("maj_att", false)) {
    uint32_t essais = p.getUInt("maj_essais", 0) + 1;
    p.putUInt("maj_essais", essais);
    p.end();
    enProbation = true; probationDepuis = millis();
    Serial.printf("[MAJ] Nouveau programme en probation (démarrage n°%u) : confirmé dès qu'il parle au serveur.\n", (unsigned)essais);
    if (essais >= 4) revenirEnArriere("la nouvelle version ne démarre pas correctement");
  } else p.end();
}

// Après un envoi réussi au serveur : la nouvelle version marche → on la confirme (fin de la probation).
inline void confirmer() {
  if (!enProbation) return;
  enProbation = false;
  Preferences p;
  if (p.begin("broodauto", false)) { p.putBool("maj_att", false); p.putUInt("maj_essais", 0); p.end(); }
  Serial.println(F("[MAJ] ✔ Nouvelle version confirmée (elle parle au serveur)."));
}

// À appeler régulièrement dans loop() : en probation et toujours aucun contact serveur après 15 min → retour arrière.
inline void surveiller() {
  if (enProbation && millis() - probationDepuis > 15UL * 60000UL)
    revenirEnArriere("nouvelle version sans contact serveur depuis 15 min");
}

}  // namespace maj
}  // namespace ba
