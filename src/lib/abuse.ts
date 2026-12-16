/**
 * Kullanıcı mesajlarında CİDDİ küfür/hakaret tespiti.
 * Politika: sohbet yalnızca kullanıcı yapay zekaya küfür/hakaret ederse durur;
 * günlük konuşma doldurucuları (amk, aq, mk, amq, oç, göt gibi) sayılmaz —
 * yanlış pozitif sıfıra yakın tutulur, sadece ağır hakaret kalıbı eşleşir.
 */
const L = "(?<![\\p{L}\\p{N}])";
const R = "(?![\\p{L}\\p{N}])";
const STEMS = [
  "orospu\\p{L}*", "piç\\p{L}*", "yarrak\\p{L}*", "yarak\\p{L}*",
  "am[ıi]n[aıe]\\p{L}*", "amc[ıi]k\\p{L}*", "s[ii̇ı]kt[ii̇ı]r\\p{L}*", "sikeyim", "sikerim", "siktir\\p{L}*", "sikik\\p{L}*",
  "sikt[ii̇ı]m\\p{L}*", "ibne\\p{L}*", "pu[sş]t\\p{L}*", "gavat\\p{L}*", "pezevenk\\p{L}*", "got\\s?veren\\p{L}*",
  "sik(?:i[sş]|iy|ey|er|ti|ik|ir|tir|im|ecek)\\p{L}*", "an[ae]n[ıi]\\s+s[ii̇ı]k\\p{L}*", "fuck\\p{L}*", "motherfucker", "bitch\\p{L}*", "asshole\\p{L}*", "dalyarak\\p{L}*", "kahpe\\p{L}*", "serefsiz\\p{L}*", "şerefsiz\\p{L}*",
];
const RE = new RegExp(`${L}(?:${STEMS.join("|")})${R}`, "iu");

export const isAbusive = (text: string): boolean => RE.test(text.toLocaleLowerCase("tr"));

/** Geçmişteki küfürlü kullanıcı mesajı sayısı. */
export const abuseStrikes = (history: { role: string; content: unknown }[]): number =>
  history.filter((m) => m.role === "user" && typeof m.content === "string" && isAbusive(m.content)).length;
