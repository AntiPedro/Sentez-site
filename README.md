# Sentez

Sade, ferah (siyah-beyaz) bir yapay zeka sohbet arayüzü. React + Vite + Tailwind CSS ile yapıldı.

## Özellikler

- **Vizör tamburu model seçici**: Composer'daki model düğmesine bas; Snap / Wave / Flow / Foto serilerini seç, tamburu sürükle, fırlat, kaydır ya da ok tuşlarıyla çevir. Altında **çaba** kadranı (düşük / orta / yüksek).
- **Kod sohbette değil, sağ panelde**: Sentez kod yazınca sohbette yalnızca bir **dosya kartı** görünür (ör. `index.html · 120 satır`). Panel otomatik açılır; kartı tıklayınca da açılır. Panelde canlı kod, HTML+CSS+JS birleşik önizleme, cihaz boyutları, indir / yeni sekmede aç vardır.
- `+` menüsü: dosya yükle, fotoğraf yükle, görsel oluştur
- Gerçek **Sentez API** bağlantısı (`https://sentez-api.vercel.app/v1`, OpenAI uyumlu): akışlı sohbet (SSE), muhakeme, görsel üretimi
- API anahtarı yoksa **demo mod**: sahte yanıtlar akış halinde yazılır
- Çoklu sohbet: yeniden adlandırma, silme, sabitleme, klasörler, arama (`Ctrl/Cmd + K`)
- Mesaj işlemleri: kopyala, düzenle & yeniden gönder, sil, yeniden üret, durdur; cevap dalları (`‹ 1/2 ›`)
- PDF, DOCX, TXT, CSV, JSON ve kod dosyalarından soru sorma
- Açık / koyu / sistem teması, yazı boyutu, özel talimatlar
- Sohbetleri Markdown / JSON / PDF olarak dışa aktarma
- Tüm veriler tarayıcıda (`localStorage`) saklanır; hesap, giriş ya da sunucu gerekmez

## API anahtarı

1. **Siteden** – Ayarlar → API → "API anahtarı" (önerilen; yalnızca tarayıcında saklanır)
2. **`.env`** – `.env.example` dosyasını `.env` olarak kopyala ve `VITE_SENTEZ_API_KEY` değerini doldur
3. **Kod** – `src/lib/api.ts` içindeki `BUILT_IN_API_KEY` sabiti (repo herkese açıksa pushlama)

## Geliştirme

```bash
npm install
npm run dev
npm run build
```
