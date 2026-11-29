# Spor Takip — Telefona kurulum

Uygulama 6 dosyadan oluşur: `index.html`, `style.css`, `app.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`.
Çevrimdışı çalışabilmesi için telefonda **bir kez HTTPS adresinden** açılması gerekir. Sonrasında internet olmadan da açılır.
Verilerin (hareketler, öğünler, fotoğraflar) yayın sitesine **gitmez**; yalnız telefonunda saklanır. Sitede sadece uygulamanın kodu durur.

## 1. Uygulamayı ücretsiz yayınla (bir kerelik)

### Seçenek A — GitHub Pages (kalıcı, ücretsiz)
1. github.com'da ücretsiz hesap aç.
2. Sağ üst **+** → **New repository** → ad: `spor-takip` → **Public** → **Create repository**.
3. Açılan sayfada **uploading an existing file** bağlantısına tıkla, bu klasördeki 6 dosyayı sürükle bırak → **Commit changes**.
4. **Settings → Pages** → *Branch*: `main`, klasör `/ (root)` → **Save**.
5. 1–2 dakika sonra adres: `https://KULLANICI-ADIN.github.io/spor-takip/`

### Seçenek B — Netlify Drop
1. app.netlify.com/drop adresini aç (ücretsiz hesapla giriş yap ki site silinmesin).
2. `spor-uygulamasi` klasörünü sayfaya sürükle bırak. Verilen `https://….netlify.app` adresini kullan.

## 2. Telefona yükle
- **Android (Chrome):** adresi aç → sağ üst ⋮ → **Uygulamayı yükle** / **Ana ekrana ekle**.
- **iPhone (Safari):** adresi Safari'de aç → **Paylaş** → **Ana Ekrana Ekle**.
  iPhone'da uygulamayı **her zaman ana ekrandaki simgeden** aç. Safari sekmesindeki veriler ile simgedeki veriler ayrı tutulur.

İlk açılıştan sonra uçak modunda deneyerek çevrimdışı çalıştığını kontrol et.

## 3. Yedek (önemli)
Sağ üstteki ⚙︎ → **Yedek al**. Oluşan `spor-yedek-TARİH.json` dosyasını Drive / iCloud / bilgisayara kaydet.
Telefon değişirse veya tarayıcı verisi silinirse: uygulamayı yeniden kur → ⚙︎ → **Yedekten geri yükle**.
Fotoğraflar telefonda sıkıştırılarak (en uzun kenar 1600 px) saklanır.

## Güncelleme
Dosyalarda değişiklik yaparsan `sw.js` içindeki `SURUM` değerini artır (`spor-v2`), dosyaları siteye yeniden yükle.
Telefon yeni sürümü internete bağlıyken bir sonraki açılışta alır. Verilerin silinmez.

## Bilgisayarda deneme
`index.html` dosyasına çift tıkla. Uygulama tarayıcıda çalışır, ancak bu kayıtlar yalnız bilgisayarda kalır ve telefona geçmez.
