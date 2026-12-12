import type { Attachment, Effort } from "../types";
import { modelFamily, modelThinks, prettyName } from "./models";

export type MockReply = { reasoning?: string; content: string; image?: string };

type Input = {
  prompt: string;
  attachments?: Attachment[];
  modelId: string;
  isImage: boolean;
  userName?: string;
  effort?: Effort;
};

function detectEnglish(p: string) {
  if (/[çğıöşüÇĞİÖŞÜ]/.test(p)) return false;
  return /\b(the|what|how|why|who|is|are|you|hello|hi|hey|write|explain|please|can|could|best|code|make|give|tell)\b/i.test(p);
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeImage(prompt: string) {
  const r = rng(hash(prompt));
  const baseHue = Math.floor(r() * 360);
  let blobs = "";
  for (let i = 0; i < 7; i++) {
    const hue = (baseHue + Math.floor(r() * 80) - 40 + 360) % 360;
    const sat = 55 + Math.floor(r() * 30);
    const light = 55 + Math.floor(r() * 30);
    blobs += `<circle cx="${Math.floor(r() * 1024)}" cy="${Math.floor(r() * 1024)}" r="${
      130 + Math.floor(r() * 260)
    }" fill="hsl(${hue} ${sat}% ${light}%)" opacity="${(0.55 + r() * 0.4).toFixed(2)}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="70"/></filter><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${baseHue} 40% 96%)"/><stop offset="1" stop-color="hsl(${(baseHue + 40) % 360} 45% 88%)"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#g)"/><g filter="url(#b)">${blobs}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const short = (s: string, n = 80) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

function codeSample(p: string, en: boolean) {
  const intro = en ? "Here's a clean example you can start from:" : "İşte üzerinden başlayabileceğin temiz bir örnek:";
  if (/python|\.py|\bpy\b/i.test(p)) {
    return `${intro}

\`\`\`python
def fibonacci(n: int) -> list[int]:
    """İlk n fibonacci sayısını döndürür."""
    seq = [0, 1]
    while len(seq) < n:
        seq.append(seq[-1] + seq[-2])
    return seq[:n]

print(fibonacci(10))
\`\`\`

${en ? "It runs in **O(n)** time and keeps things readable." : "**O(n)** zamanda çalışır ve okunabilir kalır."}`;
  }
  if (/react|jsx|tsx|component|bileşen/i.test(p)) {
    return `${intro}

\`\`\`tsx
import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <button
      onClick={() => setCount((c) => c + 1)}
      className="rounded-full bg-black px-5 py-2 text-white"
    >
      Tıklama: {count}
    </button>
  );
}
\`\`\`

${en ? "State lives inside the component, so it stays easy to test." : "State bileşenin içinde durur, böylece test etmesi kolay olur."}`;
  }
  if (/html|css/i.test(p)) {
    return `${intro}

\`\`\`html
<button class="pill">Merhaba</button>

<style>
  .pill {
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    background: #0d0d0d;
    color: #fff;
    transition: transform .15s ease;
  }
  .pill:hover { transform: translateY(-1px); }
</style>
\`\`\`

${en ? "Rounded corners and a tiny hover motion make it feel friendly." : "Yuvarlak köşeler ve küçük bir hover hareketi onu samimi gösterir."}`;
  }
  return `${intro}

\`\`\`ts
export function debounce<T extends (...args: any[]) => void>(fn: T, wait = 250) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const onSearch = debounce((q: string) => console.log(q), 300);
onSearch("sentez");
\`\`\`

${en ? "Use it to avoid firing work on every keystroke." : "Her tuş vuruşunda iş tetiklememek için kullanabilirsin."}`;
}

export function buildReply({ prompt, attachments = [], modelId, isImage, userName, effort = "medium" }: Input): MockReply {
  const p = prompt.trim();
  const en = detectEnglish(p);
  const name = userName?.trim();
  const model = prettyName(modelId);

  if (isImage) {
    return {
      content: en
        ? `Here's the image I made for **"${short(p, 60)}"**. This is a demo render — once the image endpoint is connected, real results will show up here.`
        : `**"${short(p, 60)}"** isteğin için bir görsel hazırladım. Bu bir demo çıktısıdır; görsel endpoint'i bağlandığında gerçek sonuçlar burada görünecek.`,
      image: makeImage(p || "sentez"),
    };
  }

  let content = "";
  let thought = "";

  if (/^(selam|merhaba|slm|sa\b|günaydın|iyi akşamlar|hello|hi\b|hey|selamun)/i.test(p)) {
    content = en
      ? `Hey${name ? " " + name : ""}! 👋 I'm **${model}**. What are we working on today?`
      : `Merhaba${name ? " " + name : ""}! 👋 Ben **${model}**. Bugün ne üzerinde çalışıyoruz?`;
    thought = en ? "A greeting. Keep it warm and short, then ask what they need." : "Bir selamlama. Sıcak ve kısa tutup ne istediğini sorayım.";
  } else if (/(kimsin|nesin|adın ne|who are you|what are you)/i.test(p)) {
    content = en
      ? `I'm **${model}**, part of the Sentez model family. Right now I'm answering in demo mode with mock replies, but the model list comes live from the Sentez API.`
      : `Ben **${model}**, Sentez model ailesinin bir parçasıyım. Şu an demo modunda sahte yanıtlar veriyorum; ama model listesi canlı olarak Sentez API'sinden geliyor.`;
    thought = en ? "They ask about my identity. Answer honestly: demo mode." : "Kimliğimi soruyor. Dürüstçe cevaplayayım: şu an demo modundayım.";
  } else if (/(teşekkür|sağ ?ol|eyvallah|thanks|thank you)/i.test(p)) {
    content = en ? "Anytime! Let me know if you need anything else. ✨" : "Rica ederim! Başka bir şeye ihtiyacın olursa söylemen yeterli. ✨";
    thought = en ? "A thank-you. Short and friendly." : "Bir teşekkür. Kısa ve samimi cevap vereyim.";
  } else if (/(kod|code|fonksiyon|function|script|react|python|javascript|typescript|html|css|bileşen|component)/i.test(p)) {
    content = codeSample(p, en);
    thought = en
      ? "They want code. A short, runnable example with a one-line explanation is best."
      : "Kod istiyor. Kısa, çalıştırılabilir bir örnek ve tek satırlık açıklama en iyisi.";
  } else if (/(en iyi|best|öner|recommend|liste|list|karşılaştır|compare|fark|nedir|what is)/i.test(p)) {
    content = en
      ? `There isn't a single answer — it depends on what you need. Here's a quick breakdown:

### 1. Start simple
- **Best for:** getting a working baseline fast.
- **Why:** fewer moving parts, easier to change later.

### 2. Go deeper where it matters
- **Best for:** the parts users actually touch.
- **Why:** polish pays off where attention is highest.

### 3. Measure, then decide
- **Best for:** settling debates with data.
- **Why:** small experiments beat long discussions.

> Tell me a bit more about your goal and I'll narrow it down.`
      : `Tek bir doğru cevap yok, ihtiyacına göre değişir. İşte kısa bir özet:

### 1. Basit başla
- **Şunun için ideal:** hızlıca çalışan bir temel kurmak.
- **Neden:** daha az parça, sonradan değiştirmesi kolay.

### 2. Önemli yerde derinleş
- **Şunun için ideal:** kullanıcının gerçekten dokunduğu kısımlar.
- **Neden:** cila, dikkatin en yüksek olduğu yerde işe yarar.

### 3. Ölç, sonra karar ver
- **Şunun için ideal:** tartışmaları veriyle bitirmek.
- **Neden:** küçük denemeler uzun tartışmalardan iyidir.

> Hedefin hakkında biraz daha bilgi verirsen seçenekleri daraltabilirim.`;
    thought = en
      ? "An open recommendation question. Offer a structured overview with trade-offs, then ask for more context."
      : "Açık uçlu bir öneri sorusu. Artı/eksileriyle yapılı bir özet sunup bağlam isteyeyim.";
  } else {
    content = en
      ? `Good question. You asked: *"${short(p, 90)}"*

Here's how I'd approach it:

1. **Clarify the goal** — what does a good result look like?
2. **Break it down** — split it into small, checkable steps.
3. **Iterate** — try the smallest step first and adjust.

This is a **mock reply** from **${model}**. When the chat endpoint is connected, you'll get real answers here.`
      : `Güzel soru. Şunu sordun: *"${short(p, 90)}"*

Ben şöyle yaklaşırdım:

1. **Hedefi netleştir** — iyi bir sonuç neye benzer?
2. **Parçala** — küçük ve kontrol edilebilir adımlara böl.
3. **Tekrarla** — en küçük adımı dene ve ayarla.

Bu, **${model}** modelinden gelen bir **mock yanıttır**. Sohbet endpoint'i bağlandığında burada gerçek cevaplar göreceksin.`;
    thought = en
      ? `The user wrote: "${short(p, 60)}". No special intent detected, so I'll give a general step-by-step approach.`
      : `Kullanıcı şunu yazdı: "${short(p, 60)}". Özel bir niyet yok; genel, adım adım bir yaklaşım sunacağım.`;
  }

  if (attachments.length) {
    const names = attachments.map((a) => a.name).join(", ");
    content =
      (en
        ? `📎 I received ${attachments.length} file${attachments.length > 1 ? "s" : ""}: *${short(names, 80)}*.\n\n`
        : `📎 ${attachments.length} dosya aldım: *${short(names, 80)}*.\n\n`) + content;
  }

  // Çaba: düşük = kısa düşünme, yüksek = daha uzun, adım adım düşünme
  const thinks = modelThinks(modelId) || (effort === "high" && modelFamily(modelId) !== "snap");
  const plan = en
    ? ["understand intent", "pick a format", "keep the tone friendly", "double-check the answer"]
    : ["niyeti anla", "uygun formatı seç", "tonu samimi tut", "cevabı bir kez daha kontrol et"];
  let reasoning: string | undefined;
  if (thinks) {
    if (effort === "low") {
      reasoning = thought;
    } else if (effort === "medium") {
      reasoning = `${thought}\n\n${en ? "Plan" : "Plan"}: ${plan.map((x, i) => `${i + 1}) ${x}`).join(", ")}.`;
    } else {
      reasoning = `${thought}\n\n${plan.map((x, i) => `${i + 1}. ${x[0].toUpperCase()}${x.slice(1)}`).join("\n")}\n\n${
        en
          ? "Verification: re-reading the draft, checking edge cases, tightening the wording."
          : "Doğrulama: taslağı yeniden okuyorum, uç durumları kontrol ediyorum, ifadeyi sadeleştiriyorum."
      }`;
    }
  }

  return { reasoning, content };
}
