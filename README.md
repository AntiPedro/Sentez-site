# Sentez

Sade, ferah (siyah-beyaz) bir yapay zeka sohbet arayüzü. React + Vite + Tailwind CSS ile yapıldı.

## Özellikler

- Modeller composer içindeki sade seçiciden seçilir (sadece model adları + **çaba**: düşük / orta / yüksek)
- `+` menüsü: dosya yükle, fotoğraf yükle, görsel oluştur, ayarlar
- Gerçek **Sentez API** bağlantısı (`https://sentez-api.vercel.app/v1`, OpenAI uyumlu): akışlı sohbet (SSE), muhakeme, görsel üretimi
- Modeller canlı olarak `/v1/models` adresinden çekilir (çevrimdışıysa yerel listeye düşer)
- API anahtarı yoksa **demo mod**: sahte yanıtlar akış halinde yazılır
- Çoklu sohbet: yeniden adlandırma, silme, arama (`Ctrl/Cmd + K`)
- Mesaj işlemleri: kopyala, düzenle & yeniden gönder, sil, yeniden üret, durdur
- Dosya / görsel ekleme (butonla, sürükle-bırak veya yapıştırarak)
- Siyah-beyaz açık / koyu / sistem teması, yazı boyutu, özel talimatlar
- Claude tarzı ayarlar penceresi: sol menü, arama, Genel / Görünüm / Talimatlar / API / Veriler / Kısayollar
- Sohbetleri dışa aktarma
- Tüm veriler varsayılan olarak tarayıcıda (`localStorage`) saklanır

### Öne çıkanlar

| Özellik | Nasıl kullanılır |
| --- | --- |
| **Vizör davulu model seçici** | Composer'daki model düğmesi. Seriyi (Snap · Wave · Flow · Foto) seç, model adlarının sarıldığı metal davulu sürükle, fırlat, kaydır ya da ok tuşlarıyla çevir; altındaki kadranla çabayı ayarla. |
| **Kod dosya olarak, sağ panelde** | Sentez kod yazınca sohbette kod yerine bir dosya kartı görünür; kod sağ panelde canlı yazılır, HTML/SVG için önizleme, cihaz boyutları, indirme ve yeni sekmede açma vardır. |
| **Paylaşma linki** | Sağ üstteki paylaş düğmesi. İçerik bağlantıya gömülür, sunucuda saklanmaz (salt okunur). |
| **Arama, sabitleme, klasör** | `Ctrl/Cmd + K` ile mesaj içeriğinde arama. Sohbetin `⋯` menüsünden sabitle, klasöre taşı. |
| **Sesli giriş ve okuma** | Mikrofon düğmesiyle konuşarak yaz; yanıtın altındaki hoparlörle dinle. |
| **Cevap dalları** | Yeniden üretme / düzenleme eski sürümü silmez; `‹ 1/2 ›` ile dallar arasında gez. |
| **Web araması** | `+` → "Web'de ara". Vikipedi kaynaklı sonuçlar yanıtın altında listelenir. |
| **Belgeden soru sorma** | PDF, DOCX, TXT, CSV, JSON, kod dosyası ekle; sorunla en alakalı bölümler modele gönderilir. |
| **Kullanım sayacı** | Kenar çubuğunda günlük özet, Ayarlar → Kullanım'da 14 günlük grafik. |

### Kod panelinde çalıştırma (sunucusuz)

| Tür | Nasıl çalışır |
| --- | --- |
| **JavaScript** | Panelde **Çalıştır** sekmesi; izole iframe'de çalışır, `console.log` çıktısı panelde görünür. |
| **Node / npm projesi** | Yanıtta `package.json` varsa **Node'da çalıştır** düğmesi çıkar. [WebContainers](https://webcontainers.io) ile `npm install` ve `npm run dev` tarayıcıda çalışır (`/runner.html`, yeni sekme). |
| **Çok dosyalı proje** | Dosya adları klasör yoluyla algılanır (`src/App.jsx`), panelden ZIP olarak indirilir. |

**Hosting notu:** Node çalıştırıcı yalnızca `/runner*` sayfasında `COOP: same-origin` ve `COEP: require-corp` başlıklarına ihtiyaç duyar; `netlify.toml` ve `vercel.json` içinde ayarlı, ana uygulama etkilenmez. WebContainers ticari kullanımda StackBlitz lisansı gerektirebilir.
| **Python çalıştırma (WebAssembly)** | Python kod dosyası yan panelde açılınca **Çalıştır**'a bas. Pyodide ile tarayıcıda çalışır (sunucu yok); `print` çıktısı, matplotlib grafikleri ve eksik paketler için otomatik `pip` (micropip) desteklenir. İlk çalıştırmada ~10 MB indirilir. `input()` desteklenmez. |
