# GOOMIX: Color Mix & Merge

Sevimli boya lekelerini kavanoza bırakıp **gerçek boya gibi renk karıştırdığın** bir birleştirme oyunu. Kırmızı + Sarı = Turuncu! Android ve iOS için tek kod tabanı. Gelir modeli: AdMob reklamları (ödüllü, geçiş, banner).

## Hızlı başlangıç

```powershell
npm install
```

```powershell
npm run dev
```

Tarayıcıda `http://localhost:5173` adresini aç. Aynı Wi-Fi'deki telefondan da, terminalde yazan ağ adresiyle oynanabilir. Tarayıcıda reklamlar "simüle" gösterilir.

## Klasörler

| Klasör | İçerik |
|---|---|
| `src/` | Oyun (TypeScript, Canvas2D): fizik, renk modeli, çizim, ses, arayüz, reklam |
| `android/`, `ios/` | Capacitor native projeleri |
| `assets/` | Native ikon ve splash kaynakları. `assets/art/icon.png` ve `assets/art/feature.png`: ikon ve tanıtım görselinin ana çizimleri |
| `store/` | Mağaza görselleri ve metinleri (TR/EN) |
| `marketing/` | Sosyal medya görselleri, tanıtım videoları, pazarlama planı |
| `docs/` | Yayınlama rehberi, gizlilik politikası, app-ads.txt |
| `tools/` | Görsel, ekran görüntüsü, video üretim ve denge simülasyonu araçları |

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run typecheck` | Tip kontrolü |
| `npm run android:apk` | Test APK'sı → `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run android:bundle` | Play için imzalı AAB → `android/app/build/outputs/bundle/release/app-release.aab` |
| `npm run android` / `npm run ios` | Android Studio / Xcode'da aç |
| `npm run assets` | İkon, splash, mağaza görselleri ve ekran görüntülerini yeniden üret (dev sunucusu açıkken) |
| `npm run brand` | Sadece ikonları ve Play tanıtım görselini `assets/art/` içindeki çizimlerden yeniden üret (dev sunucusu açıkken) |
| `npm run video` | 16 saniyelik dikey tanıtım videolarını üret (dev sunucusu açıkken, ffmpeg gerekir) |

## Yayınlamak için

👉 **[docs/YAYINLAMA_REHBERI.md](docs/YAYINLAMA_REHBERI.md)**: AdMob, Play Console, App Store adımları.

👉 **[marketing/PAZARLAMA_PLANI.md](marketing/PAZARLAMA_PLANI.md)**: TikTok / Instagram / YouTube stratejisi.

> ⚠️ `android/goomix-upload.jks` ve `android/keystore.properties` dosyalarını güvenli bir yere yedekle ve kimseyle paylaşma.
