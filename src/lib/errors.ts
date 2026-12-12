export type ErrorCode =
  | "auth"
  | "network"
  | "timeout"
  | "rate_limit"
  | "server"
  | "model_unavailable"
  | "image_failed"
  | "content_filtered"
  | "context_too_long"
  | "file_too_large"
  | "file_too_many"
  | "file_unsupported"
  | "unknown";

export type ErrorInfo = {
  title: string;
  text: string;
  /** "Tekrar dene" butonu gösterilsin mi? */
  retry: boolean;
};

/** Hazır hata mesajları. Bir hata oluştuğunda yalnızca kodunu vermek yeterli. */
export const ERRORS: Record<ErrorCode, ErrorInfo> = {
  auth: {
    title: "API anahtarı geçersiz",
    text: "Anahtar eksik ya da hatalı. Ayarlar → API bölümünden anahtarını kontrol et.",
    retry: false,
  },
  network: {
    title: "Bağlantı kurulamadı",
    text: "İnternet bağlantını kontrol edip tekrar dene.",
    retry: true,
  },
  timeout: {
    title: "İstek zaman aşımına uğradı",
    text: "Sunucu zamanında yanıt vermedi. Biraz sonra tekrar dene.",
    retry: true,
  },
  rate_limit: {
    title: "Çok fazla istek",
    text: "Kısa sürede çok fazla mesaj gönderdin. Birkaç saniye bekleyip tekrar dene.",
    retry: true,
  },
  server: {
    title: "Sunucu hatası",
    text: "Bir şeyler ters gitti. Bu bizden kaynaklanıyor, lütfen tekrar dene.",
    retry: true,
  },
  model_unavailable: {
    title: "Model şu an kullanılamıyor",
    text: "Seçtiğin model geçici olarak yanıt vermiyor. Başka bir model seçmeyi dene.",
    retry: true,
  },
  image_failed: {
    title: "Görsel oluşturulamadı",
    text: "Görsel üretilirken bir sorun oluştu. İstemi biraz değiştirip tekrar dene.",
    retry: true,
  },
  content_filtered: {
    title: "İstek yanıtlanamadı",
    text: "Bu istek güvenlik kuralları nedeniyle yanıtlanamıyor. Farklı bir şekilde ifade etmeyi dene.",
    retry: false,
  },
  context_too_long: {
    title: "Sohbet çok uzun",
    text: "Bu sohbet modelin sınırını aştı. Yeni bir sohbet başlatmayı dene.",
    retry: false,
  },
  file_too_large: {
    title: "Dosya çok büyük",
    text: "Dosya boyutu en fazla 10 MB olabilir.",
    retry: false,
  },
  file_too_many: {
    title: "Çok fazla dosya",
    text: "Bir mesaja en fazla 5 dosya ekleyebilirsin.",
    retry: false,
  },
  file_unsupported: {
    title: "Dosya türü desteklenmiyor",
    text: "Bu dosya türü şu an eklenemiyor.",
    retry: false,
  },
  unknown: {
    title: "Beklenmeyen bir hata oluştu",
    text: "Yanıt üretilemedi. Lütfen tekrar dene.",
    retry: true,
  },
};

export function getError(code?: string): ErrorInfo {
  return ERRORS[(code as ErrorCode) in ERRORS ? (code as ErrorCode) : "unknown"];
}
