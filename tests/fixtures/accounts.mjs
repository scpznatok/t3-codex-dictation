export async function transcribeDesktop(subject, wav, signal) {
  signal.throwIfAborted();
  if (!subject || Buffer.from(wav).toString("ascii", 0, 4) !== "RIFF") {
    throw new Error("Invalid test input");
  }
  return "Offline WAV received";
}
console.info("VOICE_LAB_SERVER_018");
let active;
export async function accountStatus() {
  return {
    "codex-dictation": !!active,
    dictationProfiles: JSON.stringify({
      active,
      accounts: [
        { name: "T3 Code (acc1)", id: "first" },
        { name: "Codex CLI", id: "second" },
      ],
    }),
  };
}
export async function configure(_, id) {
  if (!["first", "second"].includes(id)) throw Error("Invalid fixture");
  active = id;
}
