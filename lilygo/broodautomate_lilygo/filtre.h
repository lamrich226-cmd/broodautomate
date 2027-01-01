// ============================================================
// BROODAUTOMATE — Filtre des relevés (v1.3)
// Avant l'envoi 4G, le boîtier jette les lignes que Broodautomate n'utilise pas
// (caisse CA*, jetons TA2, lecteur DA1, réglages MA5…) et ne garde des températures
// que les nouvelles. Le relevé allégé reste un vrai relevé EVA-DTS : le nombre de
// lignes (SE) et le contrôle G85 sont recalculés, Broodautomate le lit comme avant.
// Si le relevé reçu est abîmé (G85 faux) ou pas reconnu : il part tel quel, sans filtre.
// Ce fichier ne dépend pas d'Arduino (il est essayé sur ordinateur).
// ============================================================
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <map>
#include <string>
#include <vector>

namespace ba {
namespace filtre {

inline uint16_t crc16(const std::string& s) {
  uint16_t c = 0;
  for (unsigned char b : s) {
    c ^= b;
    for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1);
  }
  return c;
}

// Les champs d'une ligne EVA-DTS (séparés par « * »)
inline std::vector<std::string> champs(const std::string& l) {
  std::vector<std::string> f(1);
  for (char c : l) { if (c == '*') f.emplace_back(); else f.back() += c; }
  return f;
}
inline bool commence(const std::string& l, const char* t) { return l.compare(0, std::char_traits<char>::length(t), t) == 0; }

// Contrôle G85 d'un relevé : CRC-16 de la ligne ST jusqu'à la ligne avant G85, fins de ligne CRLF
inline std::string g85De(const std::vector<std::string>& l, size_t iSt, size_t iG85) {
  std::string zone;
  for (size_t i = iSt; i < iG85; i++) { zone += l[i]; zone += "\r\n"; }
  char b[8]; snprintf(b, sizeof b, "%04X", crc16(zone));
  return b;
}

// Clé « AAMMJJhhmm » d'une ligne MA5*TEMPER*AAMMJJ*hhmm*valeur (pour savoir si la température est nouvelle)
inline std::string cleTemp(const std::vector<std::string>& f) { return (f.size() > 3 ? f[2] + f[3] : std::string()); }

// Relevé allégé.  vue = clé de la dernière température déjà envoyée (vide = aucune : on les envoie toutes) ;
// elle est mise à jour avec la plus récente de ce relevé.  Les octets d'origine des lignes gardées ne changent pas.
inline std::string alleger(const std::string& src, std::string& vue) {
  const char* eol = src.find("\r\n") != std::string::npos ? "\r\n" : "\n";
  std::vector<std::string> l;
  { std::string cur; for (char c : src) { if (c == '\n') { if (!cur.empty() && cur.back() == '\r') cur.pop_back(); l.push_back(cur); cur.clear(); } else cur += c; }
    if (!cur.empty()) { if (cur.back() == '\r') cur.pop_back(); l.push_back(cur); } }
  size_t iSt = l.size(), iG85 = l.size(), iSe = l.size();
  for (size_t i = 0; i < l.size(); i++) {
    if (iSt == l.size() && commence(l[i], "ST*")) iSt = i;
    else if (iSt != l.size() && iG85 == l.size() && commence(l[i], "G85*")) iG85 = i;
    else if (iSt != l.size() && commence(l[i], "SE*")) { iSe = i; break; }
  }
  if (iSt == l.size() || iSe == l.size()) return src;                      // pas un relevé EVA-DTS complet
  if (iG85 != l.size()) {                                                  // relevé abîmé : pas touché
    std::string annonce = l[iG85].size() > 4 ? l[iG85].substr(4) : "";
    std::string bon = g85De(l, iSt, iG85), inverse = bon.substr(2) + bon.substr(0, 2);
    for (auto& c : annonce) if (c >= 'a' && c <= 'f') c = (char)(c - 32);
    while (annonce.size() < 4) annonce = "0" + annonce;
    if (annonce != bon && annonce != inverse) return src;
  }
  std::vector<std::string> sortie;
  std::string plusRecente = vue;
  int derniereTemp = -1; std::string cleDerniere;                          // la température la plus récente du relevé (gardée même si elle n'est pas nouvelle)
  for (size_t i = 0; i < l.size(); i++) {
    const std::string& ligne = l[i];
    if (i < iSt || i > iSe) { sortie.push_back(ligne); continue; }          // DXS… / DXE…
    if (i == iSt || i == iSe || i == iG85) { sortie.push_back(ligne); continue; }   // recalculés plus bas
    bool garde = false;
    if (commence(ligne, "ID1*") || commence(ligne, "ID5*") || commence(ligne, "VA1*") || commence(ligne, "DA2*") ||
        commence(ligne, "PA1*") || commence(ligne, "PA2*") || commence(ligne, "LA1*") ||
        commence(ligne, "EA1*") || commence(ligne, "EA2*") || commence(ligne, "EA3*") || commence(ligne, "EA7*")) garde = true;
    else if (commence(ligne, "MA5*")) {
      auto f = champs(ligne);
      const std::string& e = f.size() > 1 ? f[1] : std::string();
      if (e == "ERROR" || e == "POW ON" || e == "POW OFF") garde = true;
      else if (e == "TEMPER") {
        std::string k = cleTemp(f);
        if (!k.empty() && (derniereTemp < 0 || k >= cleDerniere)) { derniereTemp = (int)sortie.size(); cleDerniere = k; }
        if (vue.empty() || k > vue) garde = true;
        if (k > plusRecente) plusRecente = k;
        if (!garde) { sortie.push_back(std::string("\x01") + ligne); continue; }   // repère : retirée à la fin si une plus récente est gardée
      }
    }
    if (garde) sortie.push_back(ligne);
  }
  // températures : les nouvelles ; s'il n'y en a aucune de nouvelle, la plus récente (Broodautomate affiche toujours la température)
  bool uneTemp = false;
  for (auto& s : sortie) if (commence(s, "MA5*TEMPER")) { uneTemp = true; break; }
  std::vector<std::string> final;
  for (size_t i = 0; i < sortie.size(); i++) {
    const std::string& s = sortie[i];
    if (!s.empty() && s[0] == '\x01') { if (!uneTemp && (int)i == derniereTemp) final.push_back(s.substr(1)); continue; }
    final.push_back(s);
  }
  vue = plusRecente;
  // SE : nombre de lignes de ST à SE ; G85 : contrôle recalculé
  size_t a = 0, g = final.size(), s = final.size();
  for (size_t i = 0; i < final.size(); i++) {
    if (!a && commence(final[i], "ST*")) a = i + 1;
    if (a && g == final.size() && commence(final[i], "G85*")) g = i;
    if (a && commence(final[i], "SE*")) { s = i; break; }
  }
  if (!a || s == final.size()) return src;
  if (g != final.size()) { std::vector<std::string> tmp(final.begin(), final.end()); final[g] = "G85*" + g85De(tmp, a - 1, g); }
  { auto f = champs(final[s]); f.resize(f.size() < 4 ? 4 : f.size()); f[1] = std::to_string(s - (a - 1) + 1);
    std::string n; for (size_t k = 0; k < f.size(); k++) { if (k) n += '*'; n += f[k]; } final[s] = n; }
  std::string o;
  for (auto& x : final) { o += x; o += eol; }
  return o;
}


// ============================================================
// v1.7 : RELEVÉ ALLÉGÉ « SEULEMENT CE QUI A CHANGÉ » (Power Lift, EVA-DTS DDCMP)
// La machine renvoie à chaque lecture tout son journal (erreurs, coupures, portes…) : ~1,2 Ko identiques d'un relevé
// à l'autre. Le boîtier garde en mémoire (mémoire permanente NVS : elle tient après une coupure de courant) ce que
// le serveur a déjà reçu, et n'envoie ensuite que :
//   • toujours : les compteurs de ventes (ID1, ID5, VA1, DA2, PA1, PA2, LA1) et EA3, comme avant (rien ne change pour les ventes) ;
//   • les GROUPES d'événements nouveaux ou changés, chacun en entier (toutes ses lignes) : un groupe = un code d'événement
//     à une date et une heure (EA1 + EA2), une même ligne d'erreur MA5*ERROR, le bloc des coupures (MA5*POW), EA7 ;
//   • la température (une seule ligne : la plus récente) si elle a bougé (TEMP_ECART_DIXIEMES) ou dans un relevé de contrôle ;
//   • la ligne « MA5*BOITIER*PARTIEL » : elle dit à Broodautomate que les événements absents n'ont pas changé.
// Relevé COMPLET (tous les événements, sans cette ligne) : première lecture d'une machine, mémoire vide ou d'une autre
// machine, un événement qui a disparu du journal, « Lire maintenant », et au moins une fois par jour (par sécurité).
// La mémoire n'est mise à jour qu'APRÈS la confirmation du serveur : un relevé perdu est simplement renvoyé.
// ============================================================
static const char* const MARQUE_PARTIEL = "MA5*BOITIER*PARTIEL";

// Empreinte FNV-1a 32 bits
inline uint32_t fnv(const std::string& s, uint32_t h = 2166136261u) {
  for (unsigned char b : s) { h ^= b; h *= 16777619u; }
  return h;
}

// Mémoire de ce que le serveur a déjà reçu (confirmé)
struct Memoire {
  bool valide = false;
  std::string machine;                       // « n° de série|modèle » (ligne ID1)
  uint32_t ventes = 0;                       // VA102 : ventes depuis la mise en service (ne fait que monter)
  uint32_t lectures = 0;                     // EA309 : lectures depuis la mise en service (ne fait que monter)
  std::map<uint32_t, uint32_t> groupes;      // groupe d'événements (empreinte de sa clé) → empreinte de son contenu
  bool tempConnue = false; int32_t temp = 0; // dernière température envoyée (dixièmes de °C)
  uint32_t utcComplet = 0;                   // dernier relevé complet reçu par le serveur (heure UTC, 0 = jamais)
};

// Mémoire ↔ texte (pour la mémoire permanente). Texte abîmé ou d'une autre version → mémoire vide (relevé complet).
inline std::string versTexte(const Memoire& m) {
  if (!m.valide) return "";
  char b[96];
  snprintf(b, sizeof b, ";%lu;%lu;%d;%ld;%lu;%u;", (unsigned long)m.ventes, (unsigned long)m.lectures, m.tempConnue ? 1 : 0,
           (long)m.temp, (unsigned long)m.utcComplet, (unsigned)m.groupes.size());
  std::string t = "BA17;" + m.machine + b;
  for (auto& g : m.groupes) { char x[24]; snprintf(x, sizeof x, "%08lx=%08lx,", (unsigned long)g.first, (unsigned long)g.second); t += x; }
  return t;
}
inline bool lireNombreMem(const std::string& s, size_t& p, int64_t& v, char fin) {
  size_t d = p; bool neg = false; int64_t x = 0;
  if (p < s.size() && s[p] == '-') { neg = true; p++; }
  size_t c = p;
  while (p < s.size() && s[p] >= '0' && s[p] <= '9' && p - c < 11) { x = x * 10 + (s[p] - '0'); p++; }
  if (p == c || p >= s.size() || s[p] != fin) { p = d; return false; }
  p++; v = neg ? -x : x;
  return true;
}
inline bool depuisTexte(const std::string& t, Memoire& m) {
  m = Memoire();
  if (t.compare(0, 5, "BA17;") != 0) return false;
  size_t p = 5, q = t.find(';', p);
  if (q == std::string::npos) return false;
  Memoire r; r.machine = t.substr(p, q - p); p = q + 1;
  int64_t v[6];
  for (int i = 0; i < 6; i++) if (!lireNombreMem(t, p, v[i], ';')) return false;
  // v2.0 : bornes BASSES et HAUTES avant conversion (une NVS corrompue mais de syntaxe valide ne doit pas être
  // tronquée en un compteur faux ; en cas de doute on refuse → mémoire vide → relevé complet, sans risque).
  if (v[0] < 0 || v[1] < 0 || v[4] < 0 || v[5] < 0 || v[5] > 400) return false;
  if (v[0] > 4294967295LL || v[1] > 4294967295LL || v[4] > 4294967295LL || v[3] < -2147483648LL || v[3] > 2147483647LL) return false;
  r.ventes = (uint32_t)v[0]; r.lectures = (uint32_t)v[1]; r.tempConnue = v[2] == 1; r.temp = (int32_t)v[3]; r.utcComplet = (uint32_t)v[4];
  for (int64_t i = 0; i < v[5]; i++) {
    if (p + 18 > t.size() || t[p + 8] != '=' || t[p + 17] != ',') return false;
    char* e1 = nullptr; char* e2 = nullptr;
    std::string a = t.substr(p, 8), b = t.substr(p + 9, 8);
    unsigned long k = strtoul(a.c_str(), &e1, 16), c = strtoul(b.c_str(), &e2, 16);
    if (!e1 || *e1 || !e2 || *e2) return false;
    r.groupes[(uint32_t)k] = (uint32_t)c;
    p += 18;
  }
  if (p != t.size()) return false;
  r.valide = true;
  m = r;
  return true;
}

// Ce que contient un relevé lu
struct Analyse {
  bool reconnu = false;                      // relevé EVA-DTS complet et sain (sinon : il part tel quel, comme avant)
  std::vector<std::string> l; const char* eol = "\r\n";
  size_t iSt = 0, iG85 = 0, iSe = 0;         // iG85 = l.size() s'il n'y a pas de G85
  std::string machine; bool aVentes = false, aLectures = false; uint32_t ventes = 0, lectures = 0;
  std::vector<int> groupeDe;                 // ligne → n° de groupe d'événements (-1 = pas un événement)
  std::vector<uint32_t> cleDe;               // n° de groupe → clé
  std::map<uint32_t, uint32_t> groupes;      // clé → empreinte du contenu
  int iTemp = -1; bool tempConnue = false; int32_t temp = 0;
  uint32_t empreinteVentes = 0;              // ce qui change avec une vente : ID1, VA1, DA2, PA1, PA2, LA1
};
inline bool nombre32(const std::string& s, uint32_t& v) {
  if (s.empty() || s.size() > 10) return false;
  uint64_t x = 0;
  for (char c : s) { if (c < '0' || c > '9') return false; x = x * 10 + (uint64_t)(c - '0'); }
  if (x > 0xFFFFFFFFull) return false;
  v = (uint32_t)x; return true;
}
inline std::string sansSeparateurs(std::string s) {
  for (auto& c : s) if (c == ';' || c == ',' || c == '=' || (unsigned char)c < 0x20 || (unsigned char)c > 0x7E) c = '_';
  return s;
}
inline Analyse analyser(const std::string& src) {
  Analyse a;
  a.eol = src.find("\r\n") != std::string::npos ? "\r\n" : "\n";
  { std::string cur; for (char c : src) { if (c == '\n') { if (!cur.empty() && cur.back() == '\r') cur.pop_back(); a.l.push_back(cur); cur.clear(); } else cur += c; }
    if (!cur.empty()) { if (cur.back() == '\r') cur.pop_back(); a.l.push_back(cur); } }
  const auto& l = a.l;
  size_t n = l.size(), iSt = n, iG85 = n, iSe = n;
  for (size_t i = 0; i < n; i++) {
    if (iSt == n && commence(l[i], "ST*")) iSt = i;
    else if (iSt != n && iG85 == n && commence(l[i], "G85*")) iG85 = i;
    else if (iSt != n && commence(l[i], "SE*")) { iSe = i; break; }
  }
  if (iSt == n || iSe == n) return a;                                   // pas un relevé EVA-DTS complet
  if (iG85 != n) {                                                      // relevé abîmé : pas touché
    std::string annonce = l[iG85].size() > 4 ? l[iG85].substr(4) : "";
    std::string bon = g85De(l, iSt, iG85), inverse = bon.substr(2) + bon.substr(0, 2);
    for (auto& c : annonce) if (c >= 'a' && c <= 'f') c = (char)(c - 32);
    while (annonce.size() < 4) annonce = "0" + annonce;
    if (annonce != bon && annonce != inverse) return a;
  }
  a.iSt = iSt; a.iG85 = iG85; a.iSe = iSe;
  a.groupeDe.assign(n, -1);
  std::map<uint32_t, int> numero;            // clé → n° de groupe
  std::vector<std::string> contenu;          // n° de groupe → contenu (toutes ses lignes, dans l'ordre)
  auto groupe = [&](const std::string& cle, size_t i, const std::string& ligne) {
    uint32_t k = fnv(cle);
    auto it = numero.find(k);
    int g;
    if (it == numero.end()) { g = (int)contenu.size(); numero[k] = g; a.cleDe.push_back(k); contenu.push_back(""); } else g = it->second;
    a.groupeDe[i] = g; contenu[g] += ligne; contenu[g] += '\n';
  };
  std::string ventes, tempMax;
  for (size_t i = iSt + 1; i < iSe; i++) {
    if (i == iG85) continue;
    const std::string& x = l[i];
    if (commence(x, "ID1*") || commence(x, "VA1*") || commence(x, "DA2*") || commence(x, "PA1*") || commence(x, "PA2*") || commence(x, "LA1*")) { ventes += x; ventes += '\n'; }
    if (commence(x, "ID1*")) {
      auto f = champs(x);
      std::string modele = f.size() > 2 ? f[2] : "";
      size_t d = modele.find_first_not_of(' '), e = modele.find_last_not_of(' ');
      modele = d == std::string::npos ? "" : modele.substr(d, e - d + 1);
      a.machine = sansSeparateurs((f.size() > 1 ? f[1] : "") + "|" + modele);
    } else if (commence(x, "VA1*")) {
      auto f = champs(x); if (f.size() > 2 && nombre32(f[2], a.ventes)) a.aVentes = true;
    } else if (commence(x, "EA3*")) {
      auto f = champs(x); if (f.size() > 9 && nombre32(f[9], a.lectures)) a.aLectures = true;
    } else if (commence(x, "EA1*")) {
      auto f = champs(x);
      std::string code = f.size() > 1 ? f[1] : "";
      groupe("EA|" + code + "|" + (f.size() > 2 ? f[2] : "") + "|" + (f.size() > 3 ? f[3] : ""), i, x);
      if (i + 1 < iSe && i + 1 != iG85 && commence(l[i + 1], "EA2*")) {
        auto g = champs(l[i + 1]);
        if (g.size() > 1 && g[1] == code) { i++; a.groupeDe[i] = a.groupeDe[i - 1]; contenu[a.groupeDe[i]] += l[i]; contenu[a.groupeDe[i]] += '\n'; }
      }
    } else if (commence(x, "EA2*")) {
      auto f = champs(x); groupe("E2|" + (f.size() > 1 ? f[1] : ""), i, x);
    } else if (commence(x, "EA7*")) {
      groupe("EA7", i, x);
    } else if (commence(x, "MA5*ERROR*")) {
      groupe("ER|" + x, i, x);
    } else if (commence(x, "MA5*POW ON*") || commence(x, "MA5*POW OFF*")) {
      groupe("POW", i, x);
    } else if (commence(x, "MA5*TEMPER*")) {
      auto f = champs(x);
      std::string k = cleTemp(f);
      if (a.iTemp < 0 || k >= tempMax) {                               // la plus récente (à égalité : la dernière de la liste)
        a.iTemp = (int)i; tempMax = k;
        std::string v = f.size() > 4 ? f[4] : "";
        bool neg = !v.empty() && v[0] == '-';
        if (!v.empty() && (v[0] == '+' || v[0] == '-')) v = v.substr(1);
        uint32_t t;
        a.tempConnue = nombre32(v, t) && t < 2000;
        a.temp = a.tempConnue ? (neg ? -(int32_t)t : (int32_t)t) : 0;
      }
    }
  }
  for (size_t g = 0; g < contenu.size(); g++) a.groupes[a.cleDe[g]] = fnv(contenu[g]);
  a.empreinteVentes = fnv(ventes);
  a.reconnu = true;
  return a;
}

// Ce qui a changé par rapport à une mémoire
struct Ecart { bool memoireOk = false, evenements = false, disparus = false, temp = false; };
inline Ecart comparer(const Analyse& a, const Memoire& m, int ecartTemp) {
  Ecart e;
  e.memoireOk = m.valide && m.machine == a.machine && (!a.aVentes || a.ventes >= m.ventes) && (!a.aLectures || a.lectures >= m.lectures);
  if (!e.memoireOk) { e.evenements = !a.groupes.empty(); e.temp = a.tempConnue; return e; }
  for (auto& g : a.groupes) { auto it = m.groupes.find(g.first); if (it == m.groupes.end() || it->second != g.second) { e.evenements = true; break; } }
  for (auto& g : m.groupes) if (!a.groupes.count(g.first)) { e.disparus = true; break; }
  if (a.tempConnue) { int32_t d = a.temp - m.temp; if (d < 0) d = -d; e.temp = !m.tempConnue || d >= ecartTemp; }
  return e;
}

// Le relevé à envoyer. base = nullptr : relevé COMPLET (tous les événements) ; sinon seulement les groupes dont le contenu
// diffère de « base », plus la ligne MARQUE_PARTIEL. avecTemp : la température la plus récente est jointe.
inline std::string construire(const Analyse& a, const Memoire* base, bool avecTemp) {
  std::vector<std::string> s;
  const auto& l = a.l;
  for (size_t i = 0; i < l.size(); i++) {
    const std::string& x = l[i];
    if (i < a.iSt || i > a.iSe) { s.push_back(x); continue; }
    if (i == a.iSe && base && a.iG85 == l.size()) s.push_back(MARQUE_PARTIEL);
    if (i == a.iG85 && base) s.push_back(MARQUE_PARTIEL);
    if (i == a.iSt || i == a.iSe || i == a.iG85) { s.push_back(x); continue; }
    if (commence(x, "ID1*") || commence(x, "ID5*") || commence(x, "VA1*") || commence(x, "DA2*") ||
        commence(x, "PA1*") || commence(x, "PA2*") || commence(x, "LA1*") || commence(x, "EA3*")) { s.push_back(x); continue; }
    if ((int)i == a.iTemp) { if (avecTemp) s.push_back(x); continue; }
    int g = a.groupeDe[i];
    if (g < 0) continue;                                                  // réglages, caisse, autres températures… : retirés
    if (!base) { s.push_back(x); continue; }
    uint32_t k = a.cleDe[(size_t)g];
    auto it = base->groupes.find(k);
    if (it == base->groupes.end() || it->second != a.groupes.at(k)) s.push_back(x);
  }
  // SE : nombre de lignes de ST à SE ; G85 : contrôle recalculé (comme alleger)
  size_t d = 0, g = s.size(), e = s.size();
  for (size_t i = 0; i < s.size(); i++) {
    if (!d && commence(s[i], "ST*")) d = i + 1;
    if (d && g == s.size() && commence(s[i], "G85*")) g = i;
    if (d && commence(s[i], "SE*")) { e = i; break; }
  }
  if (!d || e == s.size()) return std::string();
  if (g != s.size()) { std::vector<std::string> tmp(s.begin(), s.end()); s[g] = "G85*" + g85De(tmp, d - 1, g); }
  { auto f = champs(s[e]); f.resize(f.size() < 4 ? 4 : f.size()); f[1] = std::to_string(e - (d - 1) + 1);
    std::string t; for (size_t k = 0; k < f.size(); k++) { if (k) t += '*'; t += f[k]; } s[e] = t; }
  std::string o;
  for (auto& x : s) { o += x; o += a.eol; }
  return o;
}

// Faut-il envoyer un relevé, complet ou allégé, avec la température ?
//   confirmee : ce que le serveur a reçu ; enFile : ce qui est déjà dans la file d'envoi (pour ne pas remettre la même chose)
//   ventes : les compteurs ont changé depuis le dernier relevé mis en file ; controle : relevé de contrôle dû ;
//   demande : « Lire maintenant », « lire » UDP ou flux brut ; utc : heure UTC (0 = pas connue)
struct Decision { bool envoyer = false, complet = false, avecTemp = false, premier = false, evenements = false, disparus = false, temp = false, quotidien = false; };
inline Decision decider(const Analyse& a, const Memoire& confirmee, const Memoire& enFile, bool ventes, bool controle, bool demande,
                        uint32_t utc, int ecartTemp, uint32_t completH) {
  Decision d;
  Ecart eC = comparer(a, confirmee, ecartTemp);
  Ecart eF = (enFile.valide && eC.memoireOk) ? comparer(a, enFile, ecartTemp) : eC;
  d.premier = !eC.memoireOk;
  d.evenements = eF.evenements; d.disparus = eF.disparus; d.temp = eF.temp;
  d.envoyer = d.premier || ventes || eF.evenements || eF.disparus || eF.temp || controle || demande;
  if (!d.envoyer) return d;
  d.quotidien = completH > 0 && utc && (!confirmee.utcComplet || utc - confirmee.utcComplet >= completH * 3600UL);
  d.complet = d.premier || demande || eC.disparus || d.quotidien;
  d.avecTemp = d.complet || controle || eC.temp;
  return d;
}

// La mémoire une fois ce relevé reçu par le serveur
inline Memoire apres(const Analyse& a, const Memoire& base, bool complet, bool tempEnvoyee, uint32_t utc) {
  Memoire m;
  m.valide = true; m.machine = a.machine; m.groupes = a.groupes;
  m.ventes = a.aVentes ? a.ventes : base.ventes;
  m.lectures = a.aLectures ? a.lectures : base.lectures;
  if (tempEnvoyee && a.tempConnue) { m.tempConnue = true; m.temp = a.temp; }
  else if (base.valide && base.machine == a.machine) { m.tempConnue = base.tempConnue; m.temp = base.temp; }
  m.utcComplet = complet ? (utc ? utc : 1) : (base.valide && base.machine == a.machine ? base.utcComplet : 0);
  return m;
}

// ---------------- v1.4 : relevé DEX d'une FAS 480 ----------------
// Le relevé complet fait environ 5 Ko (96 températures, 18 erreurs…). On n'envoie que :
//   ID1, ID5 (heure de la machine), VA1 (ventes totales), DA2, PA1/PA2 (ventes par sélection), EA3,
//   les erreurs NOUVELLES depuis la lecture précédente (la première lecture après le démarrage sert de référence :
//   les vieilles erreurs ne déclenchent pas de notification), et UNE seule température : la plus récente.
// La machine écrit ses températures en anneau, pas dans l'ordre : la plus récente est celle qui précède le mieux
// l'heure de la machine (ID5), en tenant compte du passage de minuit.
struct ContexteDex {
  bool initialise = false;                    // la lecture de référence des erreurs a été faite
  std::map<std::string, int> erreursVues;     // texte de la ligne d'erreur → combien de fois vue
};

inline int minutesHHMM(const std::string& s) {
  if (s.size() != 4) return -1;
  for (char c : s) if (c < '0' || c > '9') return -1;
  int h = (s[0] - '0') * 10 + (s[1] - '0'), m = (s[2] - '0') * 10 + (s[3] - '0');
  return (h > 23 || m > 59) ? -1 : h * 60 + m;
}

// Ce qui change quand il se passe quelque chose : ventes (VA1, PA1, PA2) et erreurs. L'heure et les températures n'y sont pas.
inline uint32_t empreinteDex(const std::string& src) {
  std::string z;
  std::string cur;
  auto vide = [&](const std::string& l) {
    if (commence(l, "VA1*") || commence(l, "PA1*") || commence(l, "PA2*") || commence(l, "MA5*ERROR*")) { z += l; z += '\n'; }
  };
  for (char c : src) { if (c == '\n') { if (!cur.empty() && cur.back() == '\r') cur.pop_back(); vide(cur); cur.clear(); } else cur += c; }
  if (!cur.empty()) { if (cur.back() == '\r') cur.pop_back(); vide(cur); }
  uint32_t h = 2166136261u;
  for (unsigned char b : z) { h ^= b; h *= 16777619u; }
  return h;
}

inline std::string allegerDex(const std::string& src, ContexteDex& ctx) {
  const char* eol = src.find("\r\n") != std::string::npos ? "\r\n" : "\n";
  std::vector<std::string> l;
  { std::string cur; for (char c : src) { if (c == '\n') { if (!cur.empty() && cur.back() == '\r') cur.pop_back(); l.push_back(cur); cur.clear(); } else cur += c; }
    if (!cur.empty()) { if (cur.back() == '\r') cur.pop_back(); l.push_back(cur); } }
  size_t iSt = l.size(), iG85 = l.size(), iSe = l.size();
  for (size_t i = 0; i < l.size(); i++) {
    if (iSt == l.size() && commence(l[i], "ST*")) iSt = i;
    else if (iSt != l.size() && iG85 == l.size() && commence(l[i], "G85*")) iG85 = i;
    else if (iSt != l.size() && commence(l[i], "SE*")) { iSe = i; break; }
  }
  if (iSt == l.size() || iSe == l.size() || iG85 == l.size()) return src;          // pas un relevé DEX complet : tel quel
  {                                                                                 // relevé abîmé (G85 faux) : tel quel
    std::string annonce = l[iG85].size() > 4 ? l[iG85].substr(4) : "";
    std::string bon = g85De(l, iSt, iG85), inverse = bon.substr(2) + bon.substr(0, 2);
    for (auto& c : annonce) if (c >= 'a' && c <= 'f') c = (char)(c - 32);
    while (annonce.size() < 4) annonce = "0" + annonce;
    if (annonce != bon && annonce != inverse) return src;
  }
  // heure de la machine
  int horloge = -1;
  for (auto& x : l) if (commence(x, "ID5*")) { auto f = champs(x); if (f.size() > 2) horloge = minutesHHMM(f[2]); break; }
  // erreurs : comptage de ce relevé
  std::map<std::string, int> maintenant;
  for (auto& x : l) if (commence(x, "MA5*ERROR*")) maintenant[x]++;
  // température la plus récente
  int meilleure = -1, ecartMin = 100000;
  for (size_t i = 0; i < l.size(); i++) {
    if (!commence(l[i], "MA5*TEMP*")) continue;
    auto f = champs(l[i]);
    int t = f.size() > 2 ? minutesHHMM(f[2]) : -1;
    if (t < 0) continue;
    int ecart = horloge >= 0 ? ((horloge - t) % 1440 + 1440) % 1440 : (1439 - t);
    if (ecart < ecartMin) { ecartMin = ecart; meilleure = (int)i; }
  }
  std::vector<std::string> sortie;
  std::map<std::string, int> dejaGardees;
  for (size_t i = 0; i < l.size(); i++) {
    const std::string& x = l[i];
    if (i < iSt || i > iSe || i == iSt || i == iSe || i == iG85) { sortie.push_back(x); continue; }
    if (commence(x, "ID1*") || commence(x, "ID5*") || commence(x, "VA1*") || commence(x, "DA2*") ||
        commence(x, "PA1*") || commence(x, "PA2*") || commence(x, "EA3*")) { sortie.push_back(x); continue; }
    if ((int)i == meilleure) { sortie.push_back(x); continue; }
    if (commence(x, "MA5*ERROR*") && ctx.initialise) {
      int avant = 0; auto it = ctx.erreursVues.find(x); if (it != ctx.erreursVues.end()) avant = it->second;
      int deja = dejaGardees[x];
      if (deja < maintenant[x] - avant) { dejaGardees[x]++; sortie.push_back(x); }
    }
  }
  ctx.erreursVues = maintenant; ctx.initialise = true;
  // SE : nombre de lignes de ST à SE ; G85 : contrôle recalculé
  size_t a = 0, g = sortie.size(), s = sortie.size();
  for (size_t i = 0; i < sortie.size(); i++) {
    if (!a && commence(sortie[i], "ST*")) a = i + 1;
    if (a && g == sortie.size() && commence(sortie[i], "G85*")) g = i;
    if (a && commence(sortie[i], "SE*")) { s = i; break; }
  }
  if (!a || s == sortie.size() || g == sortie.size()) return src;
  sortie[g] = "G85*" + g85De(sortie, a - 1, g);
  { auto f = champs(sortie[s]); f.resize(f.size() < 3 ? 3 : f.size()); f[1] = std::to_string(s - (a - 1) + 1);
    std::string n; for (size_t k = 0; k < f.size(); k++) { if (k) n += '*'; n += f[k]; } sortie[s] = n; }
  std::string o;
  for (auto& x : sortie) { o += x; o += eol; }
  return o;
}

}  // namespace filtre
}  // namespace ba
