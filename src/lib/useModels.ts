import { useCallback, useEffect, useState } from "react";
import type { ApiModel } from "../types";
import { FALLBACK_MODELS, fetchModels } from "./models";
import { loadJSON, saveJSON } from "./utils";

export type ModelsState = {
  models: ApiModel[];
  status: "loading" | "ok" | "error";
  refresh: () => void;
};

export function useModels(): ModelsState {
  const [models, setModels] = useState<ApiModel[]>(() => {
    const cached = loadJSON<ApiModel[]>("sentez:models", []);
    return cached.length ? cached : FALLBACK_MODELS;
  });
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setStatus("loading");
    fetchModels(ctrl.signal)
      .then((list) => {
        setModels(list);
        saveJSON("sentez:models", list);
        setStatus("ok");
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setStatus("error");
      });
    return () => ctrl.abort();
  }, [tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  return { models, status, refresh };
}
