import { createHash as phoneHash } from "node:crypto";

const virtualModel = {
  id: "codex-dictation",
  name: "Codex Dictation (ChatGPT Cloud)",
  description: "Sends audio to ChatGPT through this PC. No download required.",
  size: 0,
  languages: ["uk", "en"],
  accuracy: 0,
  speed: 0,
  recommended: false,
  supportsStreaming: false,
  supportsLanguageDetection: true,
  supportsTranslation: false,
  state: "installed",
};

// Keep the remote choice out of T3's shared local-model settings.
export function createPhone(read, update, upload) {
  let busy = false;
  function key(p, grant) {
    if (!grant || !p.subject || p.subject === "desktop-bootstrap" ||
        typeof p.sessionId !== "string" || !p.sessionId ||
        !p.scopes?.has("orchestration:operate")) return null;
    // Only reuse a choice across sessions with the same authenticated proof key.
    const proof = p.proofKeyThumbprint;
    const identity = typeof proof === "string" && proof
      ? ["device", proof] : ["session", p.sessionId];
    return phoneHash("sha256").update(JSON.stringify([grant, ...identity])).digest("hex");
  }

  async function selected(p) {
    const saved = await read();
    const id = key(p, saved?.phoneGrant);
    return id && Array.isArray(saved.phoneSelections) && saved.phoneSelections.includes(id)
      ? saved.phoneGrant : null;
  }

  function change(p, enabled) {
    return update((saved) => {
      const id = key(p, saved?.phoneGrant);
      if (!id) {
        if (enabled) throw Error("Phone Dictation unavailable");
        return;
      }
      const ids = new Set(Array.isArray(saved.phoneSelections) ? saved.phoneSelections : []);
      if (ids.has(id) === enabled) return;
      if (enabled) {
        if (ids.size >= 128) throw Error("Phone Dictation unavailable");
        ids.add(id);
      } else {
        ids.delete(id);
      }
      return { ...saved, phoneSelections: [...ids] };
    });
  }

  return {
    id: virtualModel.id,
    selected,
    clear: (p) => change(p, false),
    select: (p) => change(p, true),
    async list(p, models) {
      const saved = await read();
      const id = key(p, saved?.phoneGrant);
      if (!id) return models;
      const active = Array.isArray(saved.phoneSelections) && saved.phoneSelections.includes(id);
      return [
        { ...virtualModel, active },
        ...(active ? models.map((m) => ({ ...m, active: false })) : models),
      ];
    },
    status: {
      supported: true, state: "ready", modelId: virtualModel.id,
      model: virtualModel.name, size: 0, languages: virtualModel.languages,
      supportsStreaming: false, supportsBufferedStreaming: false,
      supportsStreamPcm16: false, supportsConcurrentPreparation: false,
      supportsTranslation: false, supportsLanguageDetection: true,
      acceleration: "auto", benchmarkTier: "cpu",
      modelUnloadTimeout: "immediately", modelLoadState: "unloaded", gpuDevices: [],
    },
    async transcribe(p, grant, wav, signal) {
      if (!grant || busy)
        throw Error("Phone Dictation unavailable");
      busy = true;
      try {
        if (await selected(p) !== grant) throw Error("Phone Dictation unavailable");
        return await upload(wav, signal, grant);
      } finally {
        busy = false;
      }
    },
  };
}
