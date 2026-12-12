# Sentez

Sade, ferah (siyah-beyaz) bir yapay zeka sohbet arayüzü. React + Vite + Tailwind CSS ile yapıldı.

## Özellikler

- Modeller composer içindeki sade seçiciden seçilir (sadece model adları + **çaba**: düşük / orta / yüksek)
- `+` menüsü: dosya yükle, fotoğraf yükle, görsel oluştur, ayarlar
- Modeller canlı olarak `https://sentez-api.vercel.app/models` adresinden çekilir (çevrimdışıysa yerel listeye düşer)
- Mock (demo) yanıtlar: akış halinde yazılır, muhakeme (reasoning) bölümü, markdown ve kod blokları desteklenir
- Görsel model (`fotosentez-1`) için demo görsel üretimi
- Çoklu sohbet: yeniden adlandırma, silme, arama (`Ctrl/Cmd + K`)
- Mesaj işlemleri: kopyala, düzenle & yeniden gönder, sil, yeniden üret, durdur
- Dosya / görsel ekleme (butonla, sürükle-bırak veya yapıştırarak)
- Siyah-beyaz açık / koyu / sistem teması, sekmeli ayarlar paneli, sohbetleri dışa aktarma
- Tüm veriler tarayıcıda (`localStorage`) saklanır

## Geliştirme

```bash
npm install
npm run dev
npm run build
```
