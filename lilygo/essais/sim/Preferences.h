// Simulateur : mémoire permanente (NVS) de l'ESP32, gardée dans des fichiers du dossier d'essai.
// Un 2e lancement du simulateur dans le même dossier = le boîtier redémarré après une coupure : la mémoire est retrouvée.
#pragma once
#include <string>
#include <cstdio>
#include <cstring>
#include "Arduino.h"
extern uint32_t g_nvsEcritures;
class Preferences {
  std::string ns; bool lectureSeule = false, ouvert = false;
  std::string chemin(const char* k) const { return "nvs_" + ns + "_" + k + ".txt"; }
 public:
  bool begin(const char* nom, bool readOnly = false) {
    ns = nom; lectureSeule = readOnly;
    std::string marque = "nvs_" + ns + ".espace";
    if (readOnly) { FILE* f = fopen(marque.c_str(), "r"); if (!f) return false; fclose(f); }   // comme l'ESP32 : espace jamais créé → échec
    else { FILE* f = fopen(marque.c_str(), "w"); if (f) fclose(f); }
    ouvert = true; return true;
  }
  void end() { ouvert = false; }
  String getString(const char* k, const String& d = String()) {
    if (!ouvert) return d;
    FILE* f = fopen(chemin(k).c_str(), "rb"); if (!f) return d;
    std::string s; int c; while ((c = fgetc(f)) != EOF) s += (char)c; fclose(f);
    return String(s);
  }
  size_t putString(const char* k, const char* v) {
    if (!ouvert || lectureSeule) return 0;
    if (strlen(v) > 4000) return 0;                                  // limite d'une chaîne NVS
    FILE* f = fopen(chemin(k).c_str(), "wb"); if (!f) return 0;
    fputs(v, f); fclose(f); g_nvsEcritures++;
    return strlen(v);
  }
  bool remove(const char* k) { if (!ouvert || lectureSeule) return false; g_nvsEcritures++; return ::remove(chemin(k).c_str()) == 0; }
};
