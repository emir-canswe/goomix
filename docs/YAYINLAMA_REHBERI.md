# GOOMIX — Yayınlama Rehberi (Play Store + App Store)

Oyun, grafikler, mağaza görselleri, ikonlar ve imzalı Android paketi hazır. Bu rehberde **yalnızca senin yapabileceğin** adımlar var: hesap açmak, gerçek reklam kimliklerini girmek, gizlilik politikasını yayınlamak ve mağazaya yüklemek. Sırayla ilerle.

---

## ⚡ Hızlı liste (sırayla)

- [ ] İmza anahtarını yedekle: `android/goomix-upload.jks` + `android/keystore.properties` → USB + bulut (1. bölüm)
- [ ] GitHub Pages'i aç → gizlilik adresi çalışsın (3. bölüm)
- [ ] Play Console geliştirici hesabı aç, 25 $ öde, kimliğini doğrula (5. bölüm)
- [ ] AdMob hesabı aç, uygulamayı ve 3 reklam birimini oluştur, kimlikleri Claude'a gönder (4. bölüm)
- [ ] Gerçek reklam kimlikleriyle yeni AAB derlensin
- [ ] Play Console: uygulama oluştur, "Uygulama içeriği" formlarını doldur (cevaplar 5. bölümde ve `store/MAGAZA_METINLERI.md` içinde)
- [ ] Mağaza kaydı: metinler + `store/google-play/` görselleri
- [ ] Kapalı test: AAB'yi yükle, 12 test kullanıcısı ekle, 14 gün bekle
- [ ] Üretime gönder → inceleme 1-7 gün

---

## 0. Hazır olanlar

| Ne | Nerede |
|---|---|
| Oyunun kaynak kodu | `src/` |
| Android projesi | `android/` |
| iOS projesi (Mac + Xcode gerekir) | `ios/` |
| İmzalı Play paketi (AAB) | `android/app/build/outputs/bundle/release/app-release.aab` |
| Telefona kurulabilen test APK'sı | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Play mağaza görselleri (ikon, öne çıkan görsel, ekran görüntüleri TR/EN) | `store/google-play/` |
| App Store görselleri (1024 ikon, 6.9" ekran görüntüleri TR/EN) | `store/app-store/` |
| Mağaza metinleri (başlık, açıklama, anahtar kelimeler) | `store/MAGAZA_METINLERI.md` |
| Gizlilik politikası sayfası | `docs/privacy/index.html` |
| app-ads.txt (set-ads ile dolar) | `docs/app-ads.txt` |
| Gerçek reklam kimliklerini yazan komut | `npm run set-ads` (`tools/set-admob.mjs`) |
| Sosyal medya profil fotoğrafı ve YouTube kapak görseli | `marketing/brand/` |
| Pazarlama planı | `marketing/PAZARLAMA_PLANI.md` |

---

## 1. ÖNCE: imza anahtarını yedekle (çok önemli)

`android/goomix-upload.jks` ve `android/keystore.properties` dosyaları uygulamanın **yükleme anahtarıdır**. Şifre `keystore.properties` içinde duruyor.

- Bu iki dosyayı **en az iki ayrı yere** yedekle: bir USB bellek ve bir şifre yöneticisi ya da şifreli bulut klasörü.
- Bu dosyaları **asla** GitHub'a, WhatsApp'a ya da herkese açık bir yere koyma (`.gitignore` bunları zaten dışarıda tutuyor).
- Play App Signing açık olduğu için anahtar kaybolursa Google'dan sıfırlama istenebilir, ama bu süreç günler sürer. Yedek, bu derdi ortadan kaldırır.

## 2. Uygulama kimliği (bir kez karar ver)

`capacitor.config.ts` → `appId: 'com.goomix.colormerge'`. Bu ad Play ve App Store'da uygulamanın kalıcı kimliğidir; **ilk yüklemeden sonra değiştirilemez**. Değiştirmek istersen (ör. `com.seninadin.goomix`) ilk yüklemeden ÖNCE değiştir. Değiştirirsen şunları da güncelle:
- `android/app/build.gradle` içinde `namespace` ve `applicationId`
- Xcode'da Bundle Identifier

Ardından `npx cap sync` çalıştır.

## 3. Gizlilik politikasını yayınla (zorunlu)

Sayfa hazır ve dolduruldu: geliştirici adı **Emircan**, iletişim **canemircan38@gmail.com**. Oyun bu adresi açar:
**https://emir-canswe.github.io/GOOMIX-page/privacy/**

Adresin çalışması için bir kere GitHub Pages'i aç (1 dakika):
1. https://github.com/emir-canswe/GOOMIX-page/settings/pages adresine git.
2. **Source**: "Deploy from a branch". **Branch**: `main`, klasör: **`/ (root)`** → **Save**.
3. 1-2 dakika sonra yukarıdaki adresi aç; politika sayfası görünmeli. `https://emir-canswe.github.io/GOOMIX-page/` da oyunun küçük web sitesi olur; mağaza kaydındaki "Web sitesi" alanına bunu yaz.

## 4. AdMob (reklam geliri)

Oyun şu an **Google'ın test reklamlarıyla** çalışıyor. Gerçek gelir için:

1. https://admob.google.com adresinde hesap aç (Google hesabınla). Ödeme bilgilerini ve vergi formunu doldur.
2. **Uygulama ekle** → Android → "Uygulama henüz mağazada değil" → ad: GOOMIX. Yayınlandıktan sonra mağaza bağlantısını eşle.
3. Bu uygulama için **3 reklam birimi** oluştur: **Banner**, **Geçiş reklamı (Interstitial)**, **Ödüllü (Rewarded)**.
4. 4 kimliği bana gönder (Uygulama kimliği `ca-app-pub-…~…` ve 3 birim kimliği `ca-app-pub-…/…`). Ya da kendin şu komutla tek seferde her yere yaz (test modu da kapanır, app-ads.txt de dolar):
   ```powershell
   npm run set-ads -- <UYGULAMA_ID> <BANNER_ID> <GECIS_ID> <ODULLU_ID>
   ```
   Sonra AAB'yi yeniden derle (bkz. 8. bölüm). iOS kimlikleri için sona `--ios <app> <banner> <gecis> <odullu>` eklenir.
5. AdMob → **Gizlilik ve mesajlaşma**: AB/İngiltere için bir **GDPR onay mesajı**, ABD eyalet yasaları için bir mesaj ve iOS için **IDFA açıklama mesajı** oluştur. Oyun bu formları otomatik gösterir (UMP); Ayarlar ekranında "Reklam gizlilik seçenekleri" düğmesi de var.
6. **app-ads.txt** (sonra, gelir artırır): `set-ads` komutu `docs/app-ads.txt` dosyasını doldurur. Bu dosyanın bir alan adının **kökünde** durması gerekir (`…/goomix/app-ads.txt` sayılmaz). En kolayı: GitHub'da `emir-canswe.github.io` adında ikinci bir herkese açık repo aç, içine sadece bu dosyayı koy ve Pages'i aç. Mağaza kaydındaki web sitesini de `https://emir-canswe.github.io` yap.

> ⚠️ **Kendi reklamlarına asla tıklama**, ailene de tıklatma. AdMob bunu algılar ve hesabı kalıcı kapatır. Kendi telefonunda denemek için AdMob → Ayarlar → **Test cihazları** bölümüne telefonunu ekle.

### Çocuklar ve reklamlar (otomatik ayarlı)
Oyun ilk açılışta tarafsız bir **"Hangi yıl doğdun?"** sorusu sorar. Cevap yalnızca telefonda saklanır, hiçbir yere gönderilmez.
- **13 yaş ve altı**: kişiselleştirilmemiş, aileye uygun (G) reklamlar gösterilir; iOS izleme izni sorulmaz (COPPA ve Google Play Aile Politikası).
- **14-17 yaş**: en fazla PG reklam; 16 yaş ve altına AB onay yaşı kuralı uygulanır.
- **18 yaş ve üstü**: normal reklamlar (en fazla "Teen" içerik).

Bu sayede Play Console'da hedef kitleyi **"13 yaş altı dahil, tüm yaşlar"** olarak seçebilirsin. Reklam sıklığı `src/config.ts` → `ADS` bölümünden ayarlanır: ilk 3 oyunda hiç geçiş reklamı yok, sonra en fazla 2 oyunda bir ve en az 100 saniye arayla.

## 5. Google Play Console

1. https://play.google.com/console adresinde **geliştirici hesabı** aç (tek seferlik 25 $). Kimlik doğrulaması birkaç gün sürebilir.
2. **Yeni kişisel hesaplar için kural**: Üretime (herkese açık yayına) çıkmadan önce **kapalı test** yapman gerekir: en az **12 test kullanıcısı**, kesintisiz **14 gün**. (Google bu sayıları zaman zaman değiştiriyor; Console'da yazanı esas al.) Arkadaşlarından, ailenden ve takipçilerinden test kullanıcısı topla. Bu iş için de TikTok/Instagram'da "beta testçi arıyorum" videosu çekebilirsin.
3. **Uygulama oluştur** → Ad: `GOOMIX: Renkleri Karıştır` (metinler `store/MAGAZA_METINLERI.md` içinde), Oyun, Ücretsiz.
4. **Uygulama içeriği** bölümü:
   - Gizlilik politikası: `https://emir-canswe.github.io/GOOMIX-page/privacy/`
   - Reklamlar: **Evet, reklam içeriyor**.
   - Uygulama erişimi: Tüm işlevler kısıtlamasız.
   - İçerik derecelendirmesi (IARC anketi): Şiddet yok, kumar yok, kullanıcı etkileşimi yok, konum paylaşımı yok, dijital satın alma yok. Beklenen sonuç: **PEGI 3 / Herkes**.
   - Hedef kitle: **5 yaş altı hariç tüm gruplar** (ya da hepsi). Oyunda tarafsız yaş ekranı olduğu için "karma kitle" uyumludur. Aile politikası formunda AdMob'un **Aileler için sertifikalı** reklam SDK'sı olduğunu belirt.
   - Reklam kimliği: **Evet**, reklam amaçlı kullanılıyor.
   - **Veri güvenliği formu**: `store/MAGAZA_METINLERI.md` → "Veri güvenliği" bölümündeki cevapları kullan.
5. **Mağaza kaydı**: Metinler ve görseller (`store/google-play/`): uygulama ikonu `icon-512.png`, öne çıkan görsel `feature-graphic-1024x500.png`, telefon ekran görüntüleri `screenshots-tr/` (Türkçe kayıt) ve `screenshots-en/` (İngilizce kayıt).
6. **Sürüm yükle**: Test → Kapalı test → Yeni sürüm → `app-release.aab` dosyasını yükle. "Play Uygulama İmzalama" açık kalsın.
7. 14 günlük test bitince → **Üretim** → aynı AAB'yi (veya yenisini) yayınla. İnceleme genelde 1-7 gün sürer.

## 6. Apple App Store

iOS uygulaması derlemek için **macOS + Xcode** gerekir. Mac'in yoksa seçenekler: bir arkadaşın Mac'i, kiralık bulut Mac (MacinCloud vb.) ya da Capacitor'ı destekleyen bulut derleme servisleri (Codemagic, Ionic Appflow).

1. **Apple Developer Program**'a üye ol (yıllık 99 $): https://developer.apple.com/programs/
2. Mac'te projeyi aç: `npm install` → `npm run ios` (Xcode açılır).
3. Xcode → App target → **Signing & Capabilities** → Team'i seç; Bundle Identifier'ı `capacitor.config.ts` içindeki appId ile aynı yap.
4. Gerçek bir iPhone'da test et (reklam, ses, titreşim, paylaşım).
5. Product → **Archive** → Distribute App → App Store Connect.
6. App Store Connect'te: yeni uygulama, metinler (`store/MAGAZA_METINLERI.md`), ekran görüntüleri (`store/app-store/screenshots-tr|en/`, 1290×2796), yaş derecelendirmesi (4+), **App Privacy** (veri güvenliği bölümüyle aynı cevaplar, ek olarak "Tracking: Evet, reklam için"; ATT izni oyunda var).
7. İncelemeye gönder.

## 7. Güncelleme yayınlarken

Her yeni sürümde:
1. `android/app/build.gradle` → `versionCode` bir artır (2, 3, 4...), `versionName` değiştir ("1.0.1").
2. `src/config.ts` → `APP_VERSION` aynı sürüm.
3. iOS: Xcode'da Version ve Build numarası.
4. Komutlar:

```powershell
npm run android:bundle
```

Yeni AAB yine `android/app/build/outputs/bundle/release/` klasörüne çıkar.

## 8. Faydalı komutlar

Geliştirme sunucusu (bilgisayarda ve aynı Wi-Fi'deki telefonda tarayıcıdan oyna):
```powershell
npm run dev
```

Telefona kurulacak test APK'sı:
```powershell
npm run android:apk
```

Play için imzalı AAB:
```powershell
npm run android:bundle
```

Android Studio'da aç:
```powershell
npm run android
```

Tüm görselleri yeniden üret (`npm run dev` açıkken, ikinci bir terminalde):
```powershell
npm run assets
```

## 9. Tanıtım videoları

Hazır dikey tanıtım videoları `marketing/video/` klasöründe. Yeni bir varyasyon için `npm run dev` açıkken `npm run video` komutunu çalıştır. Kendi oynanış videolarını telefonun ekran kaydıyla çekebilirsin. Ayrıntılar `marketing/PAZARLAMA_PLANI.md` içinde.

## 10. Gelir ve büyüme ipuçları

- **Ödüllü reklamlar** en çok kazandıran türdür, oyunda 4 farklı yerde var. Oyuncuyu sinirlendirmeden gelir getirir.
- Günlük aktif kullanıcı arttıkça (≈1000+) AdMob **arabulucu ağ (mediation)** ekle: AppLovin, Unity Ads, Meta Audience Network. eCPM genelde %20-40 artar.
- İleride "Reklamları kaldır" uygulama içi satın alması (≈ 79-99 TL / 2,99 $) ve yeni kostüm paketleri eklenebilir.
- Türkçe ve İngilizce hazır. İspanyolca, Portekizce (Brezilya), Almanca, Fransızca, Japonca eklemek indirmeleri en çok artıran adımdır; metinlerin tamamı `src/i18n.ts` dosyasında.
