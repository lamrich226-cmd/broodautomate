// Outil d'essai v1.7 : fait passer une SUITE de relevés par la logique « relevé allégé » du boîtier (filtre.h),
// exactement comme releveAllege() dans boitier.cpp : mémoire confirmée, mémoire en file, machine différente, envoi perdu.
// Après chaque confirmation, la mémoire est écrite en texte puis relue (comme la mémoire permanente NVS du boîtier).
//   g++ -std=gnu++17 -I../broodautomate_lilygo allege_outil.cpp -o allege_outil && ./allege_outil plan.txt dossier_sortie
// plan.txt : une ligne par lecture de la machine : « fichier_du_relevé controle=0 demande=0 utc=1793330340 perdu=0 oubli=0 »
//   perdu=1 : le relevé n'arrive pas au serveur (pas de confirmation, il est retiré de la file) ; oubli=1 : mémoire effacée avant
// Sortie : dossier_sortie/sortie_N.txt (le relevé envoyé, vide sinon) et une ligne de résultat par lecture.
#include "filtre.h"
#include <fstream>
#include <sstream>
#include <iostream>
using namespace ba::filtre;
static std::string lire(const std::string& f) { std::ifstream i(f, std::ios::binary); std::stringstream ss; ss << i.rdbuf(); return ss.str(); }
static int opt(const std::string& l, const std::string& k, int d) { size_t p = l.find(" " + k + "="); return p == std::string::npos ? d : atoi(l.c_str() + p + k.size() + 2); }
static uint32_t optu(const std::string& l, const std::string& k) { size_t p = l.find(" " + k + "="); return p == std::string::npos ? 0 : (uint32_t)strtoul(l.c_str() + p + k.size() + 2, nullptr, 10); }
int main(int argc, char** argv) {
  if (argc < 3) return 2;
  std::ifstream plan(argv[1]);
  std::string sortie = argv[2], ligne;
  Memoire confirmee, enFile;
  bool empreinteConnue = false; uint32_t derniere = 0;
  int n = 0;
  while (std::getline(plan, ligne)) {
    if (ligne.empty()) continue;
    n++;
    std::string fichier = ligne.substr(0, ligne.find(' '));
    std::string texte = lire(fichier);
    bool controle = opt(ligne, "controle", 0), demande = opt(ligne, "demande", 0), perdu = opt(ligne, "perdu", 0);
    if (opt(ligne, "oubli", 0)) { confirmee = Memoire(); enFile = Memoire(); }
    uint32_t utc = optu(ligne, "utc");
    Analyse a = analyser(texte);
    std::string envoye;
    Decision d;
    if (a.reconnu) {
      Ecart eC = comparer(a, confirmee, 10);
      if (confirmee.valide && !eC.memoireOk) { confirmee = Memoire(); enFile = Memoire(); }
      bool ventes = !empreinteConnue || a.empreinteVentes != derniere;
      derniere = a.empreinteVentes; empreinteConnue = true;
      d = decider(a, confirmee, enFile, ventes, controle, demande, utc, 10, 24);
      if (d.envoyer) {
        envoye = construire(a, d.complet ? nullptr : &confirmee, d.avecTemp);
        Memoire m2 = apres(a, confirmee, d.complet, d.avecTemp, utc);
        enFile = m2;
        if (!perdu) {                                   // le serveur confirme : la mémoire avance (écrite puis relue, comme la NVS)
          Memoire relue; std::string t = versTexte(m2);
          if (!depuisTexte(t, relue)) { std::cerr << "mémoire illisible après écriture : " << t << "\n"; return 3; }
          confirmee = relue;
        }
      }
    }
    std::ofstream o(sortie + "/sortie_" + std::to_string(n) + ".txt", std::ios::binary); o << envoye; o.close();
    std::cout << n << " reconnu=" << a.reconnu << " envoyer=" << d.envoyer << " complet=" << d.complet << " temp=" << d.avecTemp
              << " premier=" << d.premier << " evenements=" << d.evenements << " disparus=" << d.disparus << " quotidien=" << d.quotidien
              << " octets=" << envoye.size() << " memoire=" << versTexte(confirmee).size() << "\n";
  }
  return 0;
}
