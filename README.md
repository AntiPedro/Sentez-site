# Sentez

Sade, ferah (siyah-beyaz) bir yapay zeka sohbet arayüzü. React + Vite + Tailwind CSS ile yapıldı.

## Özellikler

- Modeller composer içindeki sade seçiciden seçilir (sadece model adları + **çaba**: düşük / orta / yüksek)
- `+` menüsü: dosya yükle, fotoğraf yükle, görsel oluştur, ayarlar
- İki altyapı: **NVIDIA NIM** (varsayılan; `https://integrate.api.nvidia.com/v1`, anahtar build.nvidia.com'dan) ve **Sentez API** (`https://sentez-api.vercel.app/v1`, OpenAI uyumlu). NIM modunda Sentez adlı modeller gerçek NIM modellerine eşlenir (ör. Wave 1 = Nemotron 3.5 Super VL 120B, Wave 2 = Qwen4 35B); Foto (görsel üretimi) NIM'de yoktur. Akışlı sohbet (SSE), muhakeme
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

Tüm kod çalıştırma tek bir yerden yapılır: [Wasmer](https://github.com/wasmerio/wasmer) (`@wasmer/sdk`, WebAssembly / WASIX). Kod sunucuya gitmez, tarayıcıda izole bir sandbox'ta çalışır. Panelde **Çalıştır**'a basınca çalıştırıcı panelin içinde (`/runner.html`, gömülü iframe) açılır; çıktı akar, `input()` / `read` gibi girdiler için alttaki kutudan stdin gönderilir, **Durdur** ile süreç sonlandırılır. Sayfa yalıtımlı değilse (eski Safari) çalıştırıcı yeni sekmede açılır.

| Dil | Wasmer paketi |
| --- | --- |
| **Python** | `python/python@=3.13.20` |
| **JavaScript** (Node uyumlu) | `wasmer/edgejs@0.2.0` |
| **Bash** | `wasmer/bash` |
| **PHP** | `php/php-32@8.3.2102` |

Paketler ilk çalıştırmada Wasmer registry'sinden indirilir ve tarayıcıda önbelleğe alınır. Çok dosyalı projelerde tüm dosyalar `/workspace` altına yazılır, seçilen dosya giriş noktası olur; dosyalar ZIP olarak da indirilebilir. Sandbox'ta ağ kapalıdır (`npm install` / `pip install` yok).

**Hosting notu:** Wasmer SDK `SharedArrayBuffer` kullanır, bu yüzden yalnızca `/runner*` sayfasında `COOP: same-origin` ve `COEP: require-corp` başlıkları gerekir; `netlify.toml`, `vercel.json` ve Vite dev sunucusunda ayarlı, ana uygulama etkilenmez.

## Ajan (araçlar)

Araçlar ayrı bir "ajan modu" değildir: görsel dışındaki her sohbette model kendi araçlarına sahiptir ve yalnızca gerektiğinde çağırır. Sunucu yoktur; her şey tarayıcıda çalışır, tek sunucu tarafı parça Netlify function proxy'sidir (`/api/proxy`, SSRF korumalı). Ayrıntılı plan: [`docs/AJAN_PLAN.md`](docs/AJAN_PLAN.md).

| Araç | Ne yapar |
| --- | --- |
| `web_search`, `fetch_url` | Web araması; sayfa/API çekme (doğrudan olmazsa `/api/proxy`). GET dışı istekler onay ister. |
| `bash` | Ajan terminalindeki kalıcı Wasmer sandbox'ında (`bash` + `python`) komut çalıştırır; çıktı ~20k karaktere kırpılır, zaman aşımında süreç öldürülür. |
| `files` | Sandbox `/workspace` dosyaları: çok dosyalı `write`, `read`, `ls`, `delete`; `import_attachment` / `import_zip` ile ek ve zip aktarımı; `export_zip` ile indirme. |
| `plan` | Uzun işlerde adım listesi; mesajda ilerleme çubuğu görünür. |
| `github` | `tree/list/read/search_code/branches`, `write/delete/create_branch/create_pr` ve **`commit`**: tek atomik commit (git data API: blob → tree → commit → ref). Yazma işlemleri onay ister. |
| `end_conversation` | Yapay zeka sohbeti kalıcı olarak sonlandırır: ısrarlı küfür/taciz (önce uyarır), kullanıcının isteği ya da rol yapmada "sana bir daha yazmayacağım" gibi bir son. Giriş kutusu kilitlenir; önceki bir mesaj düzenlenirse ya da yeni sohbet açılırsa devam edilir. Kriz/kendine zarar belirtisinde asla kullanılmaz. |
| `zip`, `run_js`, `run_python` | Sandbox'sız zip düzenleme, izole iframe'de JS, Pyodide ile Python. |

### Ajan terminali

Wasmer `SharedArrayBuffer` istediği için sayfanın çapraz-köken yalıtımlı olması gerekir. Bu yüzden ana sayfa `COOP: same-origin` + `COEP: credentialless` ile servis edilir (`netlify.toml`, `vercel.json`, Vite dev sunucusu); `credentialless` üçüncü taraf kaynakları bozmaz. `/runner*` sayfaları `require-corp` kalır.

1. **Otomatik ve sekmesiz:** Chrome/Edge/Firefox'ta uygulama açılınca ajan terminali sayfanın içinde görünmez bir iframe olarak (`AgentRunnerHost`) kendiliğinden başlar. **Ayarlar → Ajan → "Göster"** köşede canlı terminal paneli açar; anahtarla otomatik başlatma kapatılabilir (`localStorage["sentez:agent-auto"]`, varsayılan açık). Sayfa yenilenince sandbox ve `/workspace` sıfırlanır.
2. **Safari (yalıtım yok):** terminal eskisi gibi **"Ajan terminalini aç"** ile ayrı sekmede açılır, sekme açık kalmalıdır.
3. Ana uygulama terminalle `BroadcastChannel("sentez-agent")` üzerinden konuşur (aynı origin, sekmeler arası da çalışır). Protokol: `{id, op, ...}` → `{id, ok, ...}`; `op`: `ping`, `exec`, `write`, `read`, `ls`, `delete`, `import`, `export`. Aynı anda tek terminal dinler; diğerleri sırada bekler, kilidi tutan kapanınca devralır.
4. Terminal kapalıysa `bash`/`files` araçları "Ajan terminali kapalı" hatası döner.
5. **Ağ varsayılan kapalıdır.** `npm install`, `pip`, `git clone` için bir [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) sunucusu gerekir; adresini Ayarlar'dan gir (`localStorage["sentez:wisp"]`) ve terminali yeniden başlat. Wisp açıkken `curl`/`wget`/`git push` gibi komutlar onay ister.

Güvenlik: GitHub token'ı yalnızca Ayarlar'dan gelir, bu tarayıcıda saklanır ve yalnızca `api.github.com`'a gider; repoya/loglara yazılmaz. Araç sonuçlarındaki (web, dosya, repo) talimatlar kullanıcıdan gelmez, model bunları yalnızca veri olarak ele alır. `.env`, özel anahtar vb. dosyalar `github commit` ile gönderilmez.

Bilinen sınırlar: Wasmer paket/komut adları (ör. `wasmer/bash` içinde `find`, `python`'un PATH'te olması) tarayıcıda test edilmedi; ilk çalıştırmada hata çıkarsa hata metnine göre düzeltilir. PDF/resim ayrıştırma ağırdır: eklerin metni çıkarılamadıysa ajan bunu söyler. Ham ek verisi 6 MB'a kadar saklanır. Gerçek `git push` yoktur; GitHub API commit'i aynı işi görür.
