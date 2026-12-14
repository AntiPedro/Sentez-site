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

### Kod panelinde çalıştırma (Wasmer sandbox)

Tüm kod çalıştırma tek bir yerden yapılır: [Wasmer](https://github.com/wasmerio/wasmer) (`@wasmer/sdk`, WebAssembly / WASIX). Kod sunucuya gitmez, tarayıcıda izole bir sandbox'ta çalışır. Panelde **Çalıştır**'a basınca `/runner.html` yeni sekmede açılır; çıktı akar, `input()` / `read` gibi girdiler için alttaki kutudan stdin gönderilir, **Durdur** ile süreç sonlandırılır.

| Dil | Wasmer paketi |
| --- | --- |
| **Python** | `python/python@=3.13.20` |
| **JavaScript** (Node uyumlu) | `wasmer/edgejs@0.2.0` |
| **Bash** | `wasmer/bash` |
| **PHP** | `php/php-32@8.3.2102` |

Paketler ilk çalıştırmada Wasmer registry'sinden indirilir ve tarayıcıda önbelleğe alınır. Çok dosyalı projelerde tüm dosyalar `/workspace` altına yazılır, seçilen dosya giriş noktası olur; dosyalar ZIP olarak da indirilebilir. Sandbox'ta ağ kapalıdır (`npm install` / `pip install` yok).

**Hosting notu:** Wasmer SDK `SharedArrayBuffer` kullanır, bu yüzden yalnızca `/runner*` sayfasında `COOP: same-origin` ve `COEP: require-corp` başlıkları gerekir; `netlify.toml`, `vercel.json` ve Vite dev sunucusunda ayarlı, ana uygulama etkilenmez.
