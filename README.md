# Sentez

Sade, ferah (siyah-beyaz) bir yapay zeka sohbet arayüzü. React + Vite + Tailwind CSS ile yapıldı.

## Özellikler

- Modeller canlı olarak `https://sentez-api.vercel.app/models` adresinden çekilir (çevrimdışıysa yerel listeye düşer)
- Mock (demo) yanıtlar: akış halinde yazılır, muhakeme (reasoning) bölümü, markdown ve kod blokları desteklenir
- Görsel model (`fotosentez-1`) için demo görsel üretimi
- Çoklu sohbet: yeniden adlandırma, silme, arama (`Ctrl/Cmd + K`)
- Mesaj işlemleri: kopyala, düzenle & yeniden gönder, sil, yeniden üret, durdur
- Dosya / görsel ekleme (butonla, sürükle-bırak veya yapıştırarak)
- Açık / yumuşak koyu / sistem teması, ayarlar paneli, sohbetleri dışa aktarma
- Tüm veriler tarayıcıda (`localStorage`) saklanır

## Geliştirme

```bash
npm install
npm run dev
npm run build
```
