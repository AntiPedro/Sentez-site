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
- Tüm veriler varsayılan olarak tarayıcıda (`localStorage`) saklanır; istersen Supabase ile bulutla eşitlenir

### Yeni eklentiler

| Özellik | Nasıl kullanılır |
| --- | --- |
| **Supabase giriş + telefon eşitleme** | Kenar çubuğunda "Giriş yap · eşitle". E-posta/şifre, şifresiz bağlantı veya Google. Sohbetler, klasörler, hafıza ve sayaçlar cihazlar arasında otomatik (gerçek zamanlı) eşitlenir. Kurulum: aşağıda. |
| **Paylaşma linki** | Sağ üstteki paylaş düğmesi. Girişliysen kısa ve kapatılabilir bağlantı (Supabase), değilsen içeriği bağlantıya gömülü salt okunur link. |
| **Arama, sabitleme, klasör** | `Ctrl/Cmd + K` ile mesaj içeriğinde arama (klasör/sabit filtreli). Sohbetin `⋯` menüsünden sabitle, klasöre taşı. |
| **Sesli giriş ve okuma** | Mikrofon düğmesiyle konuşarak yaz; yanıtın altındaki hoparlörle dinle. Ayarlar → Özellikler'den dil ve otomatik okuma. |
| **Hafıza** | Sentez kalıcı bilgileri (`<memory>` etiketiyle) kaydeder, "şunu hatırla: …" desen de eklenir. Ayarlar → Hafıza'dan yönet. |
| **Cevap dalları** | Bir yanıtı yeniden ürettiğinde ya da mesajı düzenlediğinde eski sürüm silinmez; `‹ 1/2 ›` ile dallar arasında gez. |
| **Web araması** | `+` → "Web'de ara". Tavily anahtarı varsa genel web, yoksa Vikipedi. Kaynaklar yanıtın altında listelenir. |
| **Belgeden soru sorma** | PDF, DOCX, TXT, CSV, JSON, kod dosyası ekle; uzun belgelerde sorunla en alakalı bölümler modele gönderilir. |
| **Kullanım sayacı** | Kenar çubuğunda günlük özet, Ayarlar → Kullanım'da 14 günlük grafik (tahmini token). |
| **Kod yan paneli** | Sentez site/kod yazınca sağda panel açılır: canlı kod, HTML+CSS+JS birleşik önizleme, cihaz boyutları, indir / yeni sekmede aç. Kod bloklarındaki "Yan panel" düğmesiyle de açılır. |

## Supabase kurulumu (isteğe bağlı)

1. [supabase.com](https://supabase.com)'da proje oluştur.
2. `supabase/schema.sql` dosyasını SQL Editor'de çalıştır.
3. `.env` içine `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` yaz (ya da Ayarlar → Hesap ve eşitleme'ye yapıştır). Vercel/Netlify'da aynı değişkenleri ortam değişkeni olarak ekle; paylaşım linklerinin başkalarında açılması için gerekli.
4. Authentication → URL Configuration → site adresini ekle. Google girişi için Providers → Google'ı etkinleştir.

## API anahtarı

Anahtarı üç yoldan biriyle verebilirsin (öncelik sırasıyla):

1. **Siteden** – Ayarlar → API → "API anahtarı" (önerilen; yalnızca tarayıcında saklanır)
2. **`.env`** – `.env.example` dosyasını `.env` olarak kopyala ve `VITE_SENTEZ_API_KEY` değerini doldur
3. **Kod** – `src/lib/api.ts` içindeki `BUILT_IN_API_KEY` sabiti (repo herkese açıksa pushlama)

> Not: Bu bir tarayıcı uygulaması olduğundan, derlemeye gömülen (2 ve 3) anahtarlar siteyi açan herkes tarafından görülebilir.

## Geliştirme

```bash
npm install
npm run dev
npm run build
```
