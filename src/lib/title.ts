const SMALL_TALK =
  /^(selam(un aleyk[uü]m)?|s\.?a\.?|merhaba|meraba|slm|mrb|hey|hi|hello|naber|nabe?r|nas[ıi]ls[ıi]n|g[üu]nayd[ıi]n|iyi (g[üu]nler|ak[şs]amlar|geceler)|kanka)([\s,!.?]+(kanka|naber|nas[ıi]ls[ıi]n))*[\s,!.?]*$/i;

export const UNTITLED = "Yeni sohbet";

/** Mesajdan kısa başlık çıkarır. Yalnızca selamlaşmaysa null döner. */
export function makeTitle(text: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || SMALL_TALK.test(clean)) return null;
  const words = clean.split(" ");
  let title = words.slice(0, 5).join(" ").slice(0, 40).replace(/[\s,.;:!?]+$/, "");
  if (words.length > 5) title += "…";
  return title.charAt(0).toLocaleUpperCase("tr") + title.slice(1);
}
