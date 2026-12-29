import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  accountFingerprint,
  profileHeaders,
  transcript,
  transcribeWav,
} from "../src/server/transcribe.mjs";

const profile = {
  auth_mode: "chatgpt",
  tokens: { access_token: "example", account_id: "test" },
};

test("accepts file-backed ChatGPT login only", () => {
  assert.equal(profileHeaders(profile)["ChatGPT-Account-Id"], "test");
  for (const value of [
    null,
    {},
    { ...profile, auth_mode: "apikey" },
    { ...profile, OPENAI_API_KEY: "example" },
    { tokens: profile.tokens },
  ]) {
    assert.throws(() => profileHeaders(value), /login required/);
  }
});

for (const status of [301, 307, 401, 403, 429, 500]) {
  test("rejects HTTP " + status + " without exposing the body", async () => {
    await assert.rejects(transcript(new Response("private", { status })), {
      status,
      message: "Transcription HTTP " + status,
    });
  });
}

test("validates transcript and bounds response", async () => {
  assert.equal(await transcript(Response.json({ text: " hello " })), "hello");
  await assert.rejects(transcript(Response.json({ text: " " })), /Empty/);
  await assert.rejects(
    transcript(new Response("private")),
    /Invalid transcript/,
  );
  await assert.rejects(
    transcript(new Response("a".repeat(65537))),
    /too large/,
  );
});

test("rejects changed accounts before sending", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "voice-test-"));
  const oldHome = process.env.CODEX_HOME;
  t.after(async () => {
    if (oldHome === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = oldHome;
    await rm(home, { recursive: true });
  });
  process.env.CODEX_HOME = home;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://chatgpt.com/backend-api/transcribe");
    assert.equal(options.redirect, "manual");
    assert.equal(options.body.get("file").type, "audio/wav");
    return Response.json({ text: "test result" });
  });
  const audio = Buffer.alloc(46);
  audio.write("RIFF");
  audio.writeUInt32LE(38, 4);
  audio.write("WAVE", 8);

  await assert.rejects(transcribeWav(Buffer.alloc(1)), /Invalid WAV/);
  await assert.rejects(transcribeWav(audio, AbortSignal.abort()), {
    name: "AbortError",
  });
  await assert.rejects(transcribeWav(audio), /Unreadable/);
  await writeFile(join(home, "auth.json"), JSON.stringify(profile));
  await assert.rejects(
    transcribeWav(audio, undefined, accountFingerprint("other")),
    /Account changed/,
  );
  assert.equal(fetchMock.mock.callCount(), 0);

  assert.equal(
    await transcribeWav(audio, undefined, accountFingerprint("test")),
    "test result",
  );
  assert.equal(fetchMock.mock.callCount(), 1);
});
