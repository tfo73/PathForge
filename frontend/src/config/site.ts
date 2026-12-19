/**
 * PathForge Landing Page — Merkezi Yapılandırma Dosyası
 *
 * Bora'nın ana PathForge uygulaması (başlangıç / CV yükleme ekranı) hazır olduğunda
 * yalnızca aşağıdaki `APP_URL` değişkenini güncellemeniz yeterlidir.
 */
export const APP_URL = "/app";

export const LAPTOP_MOCKUP_CONFIG = {
  /**
   * Gerçek uygulama ekran görüntüsü eklendiğinde:
   * 1. Görseli `public/images/pathforge-dashboard.png` konumuna koyun.
   * 2. Aşağıdaki değeri `"/images/pathforge-dashboard.png"` olarak güncelleyin.
   * `null` olduğu sürece mevcut temsili dashboard gösterilir.
   */
  screenshotSrc: null as string | null,
  screenshotAlt: "PathForge kariyer gelişim paneli ekran görüntüsü",
} as const;
