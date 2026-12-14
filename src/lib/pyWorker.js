/* Pyodide Web Worker (klasik worker, Blob olarak başlatılır).
   __PYODIDE_BASE__ çalışma anında CDN adresiyle değiştirilir. */
const BASE = "__PYODIDE_BASE__";
importScripts(BASE + "pyodide.js");

let py = null;
let matplotlibReady = false;

const post = (type, text, extra) => self.postMessage({ type, text, ...extra });

const MPL_SETUP = `
import os
os.environ["MPLBACKEND"] = "AGG"
import matplotlib
matplotlib.use("AGG")
import matplotlib.pyplot as plt
import io, base64, json
_sentez_imgs = []
def _sentez_show(*args, **kwargs):
    for n in plt.get_fignums():
        buf = io.BytesIO()
        plt.figure(n).savefig(buf, format="png", dpi=110, bbox_inches="tight")
        _sentez_imgs.append(base64.b64encode(buf.getvalue()).decode())
    plt.close("all")
plt.show = _sentez_show
`;

async function init() {
  post("status", "Python yükleniyor (ilk seferde ~10 MB, sonra önbellekten gelir)…");
  py = await loadPyodide({ indexURL: BASE });
  py.setStdout({ batched: (s) => post("out", s) });
  py.setStderr({ batched: (s) => post("err", s) });
}

async function flushImages() {
  if (!matplotlibReady) return;
  py.runPython("_sentez_show()");
  const json = py.runPython("json.dumps(_sentez_imgs)");
  py.runPython("_sentez_imgs.clear()");
  for (const b64 of JSON.parse(json)) post("img", "data:image/png;base64," + b64);
}

async function runCode(code) {
  if (!py) await init();
  post("status", "Çalışıyor…");
  await py.loadPackagesFromImports(code);
  if (!matplotlibReady && /matplotlib|pyplot/.test(code)) {
    py.runPython(MPL_SETUP);
    matplotlibReady = true;
  }
  // Eksik paket çıkarsa micropip ile PyPI'dan kurup tekrar dene (en fazla 4 kez)
  for (let attempt = 0; ; attempt++) {
    try {
      await py.runPythonAsync(code);
      break;
    } catch (err) {
      const msg = String((err && err.message) || err);
      const m = /ModuleNotFoundError: No module named '([\w]+)/.exec(msg);
      if (!m || attempt >= 4) throw err;
      post("status", "Paket kuruluyor: " + m[1] + "…");
      await py.loadPackage("micropip");
      const micropip = py.pyimport("micropip");
      try {
        await micropip.install(m[1]);
      } catch (e) {
        throw new Error(msg + "\n\n(pip ile de kurulamadı: " + m[1] + ")");
      }
      post("status", "Çalışıyor…");
    }
  }
  await flushImages();
}

self.onmessage = async (e) => {
  if (e.data.type !== "run") return;
  try {
    await runCode(e.data.code);
    post("done", "");
  } catch (err) {
    // Python traceback'inin sadece yararlı kısmını göster
    post("error", String((err && err.message) || err).trim());
  }
};
