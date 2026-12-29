import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

const endpoint = "https://chatgpt.com/backend-api/transcribe";
const maxResponse = 64 * 1024;

export class TranscriptionError extends Error {
  constructor(status) {
    super("Transcription HTTP " + status);
    this.status = status;
  }
}

export function profileHeaders(profile) {
  const { access_token: token, account_id: account } = profile?.tokens ?? {};
  const legacy = profile?.auth_mode == null && profile?.tokens?.id_token;
  if (
    (!legacy && profile?.auth_mode !== "chatgpt") ||
    profile?.OPENAI_API_KEY ||
    typeof token !== "string" ||
    !/^[!-~]+$/.test(token) ||
    typeof account !== "string" ||
    !/^[a-zA-Z0-9_-]+$/.test(account)
  ) {
    throw new Error("ChatGPT login required");
  }
  return { Authorization: "Bearer " + token, "ChatGPT-Account-Id": account };
}

export async function transcript(response) {
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new TranscriptionError(response.status);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxResponse) throw new Error("Response too large");
    chunks.push(chunk);
  }
  let result;
  try {
    result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("Invalid transcript response");
  }
  const text = result?.text;
  if (typeof text !== "string" || !text.trim())
    throw new Error("Empty transcript");
  return text.trim();
}

export async function transcribeWav(
  audio,
  signal,
  expectedAccount,
  home = process.env.CODEX_HOME,
) {
  if (
    !Buffer.isBuffer(audio) ||
    audio.length <= 44 ||
    audio.length > 16 * 1024 * 1024 ||
    audio.toString("latin1", 0, 4) !== "RIFF" ||
    audio.toString("latin1", 8, 12) !== "WAVE" ||
    audio.readUInt32LE(4) !== audio.length - 8
  ) {
    throw new Error("Invalid WAV");
  }

  if (!home || !isAbsolute(home)) throw new Error("Missing Codex profile");
  signal?.throwIfAborted();
  let profile;
  try {
    profile = JSON.parse(await readFile(join(home, "auth.json"), "utf8"));
  } catch {
    throw new Error("Unreadable Codex profile");
  }
  const headers = profileHeaders(profile);
  if (
    expectedAccount !== undefined &&
    expectedAccount !== accountFingerprint(headers["ChatGPT-Account-Id"])
  ) {
    throw new Error("Account changed");
  }
  const body = new FormData();
  body.append("file", new Blob([audio], { type: "audio/wav" }), "audio.wav");
  const timeout = AbortSignal.timeout(30000);
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
    redirect: "manual",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  return transcript(response);
}

export function accountFingerprint(id) {
  return createHash("sha256").update(id).digest("hex");
}
