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
export function createPhone(readGrant, upload) {
  const selections = new Map();
  let busy = false;
  const key = (p) =>
    p.subject && p.subject !== "desktop-bootstrap" &&
    typeof p.sessionId === "string" && p.sessionId &&
    p.scopes?.has("orchestration:operate") ? p.sessionId : null;

  async function selected(p) {
    const grant = selections.get(key(p));
    return grant && grant === (await readGrant()) ? grant : null;
  }

  return {
    id: virtualModel.id,
    selected,
    clear(p) {
      selections.delete(key(p));
    },
    async select(p) {
      const session = key(p);
      const grant = session && await readGrant();
      if (!grant) throw Error("Phone Dictation unavailable");
      for (const [id, value] of selections) {
        if (value !== grant) selections.delete(id);
      }
      if (!selections.has(session) && selections.size >= 128)
        throw Error("Phone Dictation unavailable");
      selections.set(session, grant);
    },
    async list(p, models) {
      const session = key(p);
      const grant = session && await readGrant();
      if (!grant) return models;
      const active = selections.get(session) === grant;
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
      if (!grant || selections.get(key(p)) !== grant || busy)
        throw Error("Phone Dictation unavailable");
      busy = true;
      try {
        return await upload(wav, signal, grant);
      } finally {
        busy = false;
      }
    },
  };
}
