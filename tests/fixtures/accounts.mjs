import { createPhone } from "./phone.mjs";
let saved;
export const phone = createPhone(async () => saved, async (change) => {
  saved = change(saved) ?? saved;
}, (wav, signal) =>
  transcribeDesktop("fixture", wav, signal));

export async function transcribeDesktop(subject, wav, signal) {
  signal.throwIfAborted();
  if (!subject || Buffer.from(wav).toString("ascii", 0, 4) !== "RIFF") {
    throw new Error("Invalid test input");
  }
  return "Offline WAV received";
}
console.info("VOICE_LAB_SERVER_018");
let active, login;
export async function accountStatus() {
  return {
    "codex-dictation": !!active,
    dictationProfiles: JSON.stringify({
      active,
      phone: !!saved?.phoneGrant,
      accounts: [
        { name: "T3 Code (acc1)", id: "first" },
        { name: "Codex CLI", id: "second" },
      ],
    }),
  };
}
export async function configure(_, id) {
  if (id.startsWith("login:")) {
    if (login) throw Error("Already signing in");
    await new Promise((resolve) => {
      login = { id: id.slice(6), resolve };
    });
    login = undefined;
    return;
  }
  if (login && id === "cancel:" + login.id) {
    login.resolve();
    return;
  }
  const enabled = id.startsWith("phone:");
  if (enabled) id = id.slice(6);
  if (!["first", "second"].includes(id)) throw Error("Invalid fixture");
  saved = enabled ? { phoneGrant: id } : undefined;
  active = id;
}
