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
- Tüm veriler tarayıcıda (`localStorage`) saklanır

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
