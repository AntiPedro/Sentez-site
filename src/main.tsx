import "./lib/netlifyBadge";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { SharedView } from "./components/SharedView";
import { parseShareHash } from "./lib/share";
import { loadJSON } from "./lib/utils";

function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (parseShareHash(hash)) {
    const s = loadJSON<{ supabaseUrl?: string; supabaseKey?: string }>("sentez:settings", {});
    return <SharedView hash={hash} supabaseCfg={{ supabaseUrl: s.supabaseUrl ?? "", supabaseKey: s.supabaseKey ?? "" }} />;
  }
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
