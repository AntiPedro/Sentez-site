/** Eklentiler: açık olanların talimatı her mesajla birlikte modele gider. */
export const PLUGINS = [
  { id: "kod", name: "Kod uzmanı", prompt: "Kod sorularında çalışan, eksiksiz kod ver; kod bloklarında dili belirt ve olası hataları kısaca uyar." },
  { id: "ceviri", name: "Çevirmen", prompt: "Kullanıcı yabancı dilde metin verirse Türkçeye, Türkçe metin verip çeviri isterse İngilizceye doğal biçimde çevir." },
  { id: "ogretmen", name: "Öğretmen", prompt: "Konuları basit dille, adım adım ve örnek vererek anlat." },
  { id: "yazim", name: "Yazım düzeltici", prompt: "Kullanıcı bir metin verirse yazım ve anlatım hatalarını düzelt, düzeltilmiş halini ver." },
  { id: "kisa", name: "Kısa cevap", prompt: "Gereksiz giriş yapmadan, olabildiğince kısa ve net cevap ver." },
  { id: "fikir", name: "Fikir üretici", prompt: "Fikir istendiğinde birbirinden farklı birkaç seçenek sun ve her birinin artısını eksisini söyle." },
];

export function withPlugins(systemPrompt: string, enabled: string[] = []): string {
  return [systemPrompt, ...PLUGINS.filter((p) => enabled.includes(p.id)).map((p) => p.prompt)]
    .map((s) => s.trim())
    .filter(Boolean)
    .join("\n");
}
