// Simulateur : fausses fonctions OTA de l'ESP32
#pragma once
struct esp_partition_t {};
#define ESP_OK 0
inline const esp_partition_t* esp_ota_get_next_update_partition(const esp_partition_t*) { static esp_partition_t p; return &p; }
inline const esp_partition_t* esp_ota_get_running_partition() { static esp_partition_t p; return &p; }
inline int esp_ota_set_boot_partition(const esp_partition_t*) { return ESP_OK; }
