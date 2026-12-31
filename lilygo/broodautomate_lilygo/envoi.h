// ============================================================
// BROODAUTOMATE — Préparation des envois vers Supabase
// (texte JSON, empreinte d'un relevé, lecture de la réponse)
// Ce fichier ne dépend pas d'Arduino (il est essayé sur ordinateur).
// ============================================================
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <string>

namespace ba {
namespace envoi {

// Texte → chaîne JSON. Les octets hors ASCII deviennent \u00XX : Broodautomate retrouve
// exactement les octets de la machine (indispensable pour le contrôle G85).
inline void json(std::string& o, const std::string& s) {
  o += '"';
  for (size_t i = 0; i < s.size(); i++) {
    unsigned char c = (unsigned char)s[i];
    // v1.6.1 : un caractère UTF-8 valide (é, è, ô…) devient UN \uXXXX (avant : un \u par octet → « dÃ©marrage »)
    if (c >= 0xC2 && c <= 0xEF && i + 1 < s.size() && ((unsigned char)s[i + 1] & 0xC0) == 0x80) {
      unsigned cp = 0; size_t n = 0;
      if (c < 0xE0) { cp = c & 0x1F; n = 1; }
      else if (i + 2 < s.size() && ((unsigned char)s[i + 2] & 0xC0) == 0x80) { cp = c & 0x0F; n = 2; }
      if (n) {
        for (size_t k = 1; k <= n; k++) cp = (cp << 6) | ((unsigned char)s[i + k] & 0x3F);
        if ((n == 1 && cp >= 0x80) || (n == 2 && cp >= 0x800 && (cp < 0xD800 || cp > 0xDFFF))) { char b[12]; snprintf(b, sizeof b, "\\u%04x", cp); o += b; i += n; continue; }
      }
    }
    if (c == '"') o += "\\\"";
    else if (c == '\\') o += "\\\\";
    else if (c == '\n') o += "\\n";
    else if (c == '\r') o += "\\r";
    else if (c < 0x20 || c > 0x7E) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
    else o += (char)c;
  }
  o += '"';
}

// Empreinte des compteurs d'un relevé : les lignes qui changent à chaque lecture
// (ID5 heure du relevé, EA3 nombre de lectures, G85 contrôle, SE fin, températures MA5*TEMPER) sont ignorées.
inline uint32_t empreinte(const std::string& s) {
  uint32_t h = 2166136261u;
  size_t i = 0;
  while (i < s.size()) {
    size_t e = s.find('\n', i); if (e == std::string::npos) e = s.size();
    size_t f = e; if (f > i && s[f - 1] == '\r') f--;
    bool ignore = s.compare(i, 3, "ID5") == 0 || s.compare(i, 3, "EA3") == 0 || s.compare(i, 3, "G85") == 0 || s.compare(i, 3, "SE*") == 0 || s.compare(i, 10, "MA5*TEMPER") == 0;
    if (!ignore) { for (size_t k = i; k < f; k++) { h ^= (unsigned char)s[k]; h *= 16777619u; } h ^= 0x0A; h *= 16777619u; }
    i = e + 1;
  }
  return h;
}

// Un relevé EVA-DTS complet commence par DXS et contient DXE
inline bool releveComplet(const std::string& s) {
  size_t a = s.find_first_not_of(" \r\n\t");
  return a != std::string::npos && s.compare(a, 3, "DXS") == 0 && s.find("DXE") != std::string::npos;
}

// Position de la valeur d'une clé dans une réponse JSON. Accepte les espaces autour des deux-points :
// la fonction ingest répond {"ok":true,"t":1761794340}, la base de données {"ok" : true, "t" : 1761794340}.
inline size_t apresCle(const std::string& r, const char* cle) {
  std::string k = std::string("\"") + cle + "\"";
  size_t p = 0;
  while ((p = r.find(k, p)) != std::string::npos) {
    size_t q = p + k.size();
    while (q < r.size() && (r[q] == ' ' || r[q] == '\t')) q++;
    if (q < r.size() && r[q] == ':') {
      q++;
      while (q < r.size() && (r[q] == ' ' || r[q] == '\t')) q++;
      return q;
    }
    p = q;
  }
  return std::string::npos;
}
// {"t":1761794340} → t (heure UTC du serveur) ; {"dem":12} → n° de la demande de lecture
inline bool lireNombre(const std::string& r, const char* cle, uint32_t& v) {
  size_t p = apresCle(r, cle);
  if (p == std::string::npos) return false;
  uint64_t x = 0; size_t d = p;
  while (p < r.size() && r[p] >= '0' && r[p] <= '9' && p - d < 12) { x = x * 10 + (uint64_t)(r[p] - '0'); p++; }
  if (p == d || x > 0xFFFFFFFFull) return false;
  v = (uint32_t)x;
  return true;
}
inline bool lireBool(const std::string& r, const char* cle, bool& v) {
  size_t p = apresCle(r, cle);
  if (p == std::string::npos) return false;
  if (r.compare(p, 4, "true") == 0) { v = true; return true; }
  if (r.compare(p, 5, "false") == 0) { v = false; return true; }
  return false;
}
// {"u":"https://…"} → lit une valeur texte JSON. Ne gère pas les échappements \" (inutile pour une URL, un MD5, une version).
inline bool lireTexte(const std::string& r, const char* cle, std::string& v, size_t max = 256) {
  size_t p = apresCle(r, cle);
  if (p == std::string::npos || p >= r.size() || r[p] != '"') return false;
  p++; v.clear();
  while (p < r.size() && r[p] != '"' && v.size() < max) { v += r[p]; p++; }
  return p < r.size() && r[p] == '"';
}
inline bool reponseOk(const std::string& r) { bool v = false; return lireBool(r, "ok", v) && v; }

}  // namespace envoi
}  // namespace ba
