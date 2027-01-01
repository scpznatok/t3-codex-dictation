import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

test("desktop profile selection, isolation and account changes", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "dictation-accounts-"));
  t.after(() => rm(home, { recursive: true }));
  for (const key of ["USERPROFILE", "HOME", "LOCALAPPDATA"])
    process.env[key] = home;
  assert.equal(homedir(), home);
  const { configure, accountStatus, transcribeDesktop, phone } =
    await import("../src/server/accounts.mjs");
  const local = "desktop-bootstrap";
  const status = async () =>
    JSON.parse((await accountStatus(local)).dictationProfiles);
  assert.deepEqual((await status()).accounts, []);
  for (const attempt of [1, 2]) {
    const id = "12345678-1234-4123-8123-12345678900" + attempt;
    const pending = configure(local, "login:" + id);
    const remote = assert.rejects(configure("remote", "cancel:" + id), /Unavailable/);
    const stale = assert.rejects(configure(local, "cancel:stale"), /Unknown login/);
    await configure(local, "cancel:" + id);
    await Promise.all([pending, remote, stale]);
  }
  async function create(name, id) {
    const dir = join(home, ".codex-t3", name);
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, "auth.json"),
      JSON.stringify({
        auth_mode: "chatgpt",
        tokens: { account_id: id, access_token: "test-token" },
      }),
    );
  }
  await create("acc1", "one");
  await create("acc2", "two");
  assert.deepEqual(await accountStatus("remote"), { "codex-dictation": false });
  const result = await status();
  assert.doesNotMatch(JSON.stringify(result), /test-token|\.codex-t3/);
  assert.equal(result.accounts.length, 2);
  const find = (name) => result.accounts.find((p) => p.name.includes(name)).id;
  await assert.rejects(configure("remote", find("acc1")));
  await assert.rejects(configure(local, "unknown"));
  const wav = Buffer.alloc(46);
  wav.write("RIFF");
  wav.writeUInt32LE(38, 4);
  wav.write("WAVE", 8);
  const settings = join(home, ".t3", "userdata");
  await mkdir(settings, { recursive: true });
  await writeFile(
    join(settings, "settings.json"),
    JSON.stringify({
      providerInstances: {
        a: {
          driver: "codex",
          displayName: "Work",
          config: { homePath: join(home, ".codex-t3", "acc1") },
        },
      },
    }),
  );
  assert.equal(
    (await status()).accounts.find((p) => p.id === find("acc1")).name,
    "Work",
  );
  const sent = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    sent.push(options.headers["ChatGPT-Account-Id"]);
    return Response.json({ text: "ok" });
  });
  await assert.rejects(transcribeDesktop(local, wav));
  for (const name of ["acc1", "acc2"]) {
    await configure(local, find(name));
    assert.equal((await status()).active, find(name));
    await assert.rejects(transcribeDesktop("remote", wav));
    await transcribeDesktop(local, wav);
  }
  const client = {
    subject: "paired",
    sessionId: "one",
    scopes: new Set(["orchestration:operate"]),
  };
  const second = { ...client, sessionId: "two" };
  const native = [{ id: "native", active: true }];
  await assert.rejects(phone.select(client));
  await assert.rejects(configure("paired", "phone:" + find("acc2")));
  await configure(local, "phone:" + find("acc2"));
  assert.equal((await status()).phone, true);
  for (const denied of [
    { ...client, subject: local },
    { ...client, sessionId: "" },
    { ...client, scopes: new Set() },
  ]) {
    assert.deepEqual(await phone.list(denied, native), native);
    await assert.rejects(phone.select(denied));
  }
  await phone.select(client);
  const grant = await phone.selected(client);
  assert.ok(grant);
  const restart = async (tag) => (await import("../src/server/accounts.mjs?" + tag)).phone;
  const restarted = await restart("restart");
  assert.equal(await restarted.selected(client), grant);
  assert.equal(await restarted.selected(second), null);
  const device = { ...client, proofKeyThumbprint: "test-device-key" };
  const renewed = { ...second, proofKeyThumbprint: device.proofKeyThumbprint };
  const other = { ...device, proofKeyThumbprint: "other-device-key" };
  assert.equal(await restarted.selected(device), null);
  await Promise.all([phone.select(device), phone.select(other)]);
  await configure(local, "phone:" + find("acc2"));
  const stored = await readFile(join(home, "CodexDictation", "selection.json"), "utf8");
  assert.doesNotMatch(stored, /test-device-key|other-device-key/);
  assert.equal(JSON.parse(stored).phoneSelections.length, 3);
  const restored = await restart("renewed");
  assert.equal(await restored.selected(renewed), grant);
  assert.equal(await restored.selected(other), grant);
  assert.equal(await restored.selected({ ...renewed, scopes: new Set() }), null);
  assert.equal((await restored.list(renewed, native))[0].active, true);
  await restored.clear(renewed);
  const cleared = await restart("native");
  assert.equal(await cleared.selected(device), null);
  assert.equal(await cleared.selected(other), grant);
  await assert.rejects(cleared.transcribe(device, grant, wav));
  assert.equal(await phone.selected(second), null);
  assert.deepEqual((await phone.list(client, native)).map(m => m.active), [true, false]);
  assert.deepEqual((await phone.list(second, native)).map(m => m.active), [false, true]);
  await assert.rejects(phone.transcribe(second, grant, wav));
  const pending = phone.transcribe(client, grant, wav);
  await assert.rejects(phone.transcribe(client, grant, wav));
  assert.equal(await pending, "ok");
  await phone.clear(client);
  assert.equal(await (await restart("clear")).selected(client), null);
  await assert.rejects(phone.transcribe(client, grant, wav));
  await phone.select(client);
  await configure(local, find("acc2"));
  assert.equal(await restored.selected(other), null);
  await assert.rejects(phone.transcribe(client, grant, wav));
  await configure(local, "phone:" + find("acc2"));
  assert.equal(await phone.selected(client), null);
  await phone.select(client);
  await configure(local, "phone:" + find("acc1"));
  assert.equal(await phone.selected(client), null);
  await configure(local, "phone:" + find("acc2"));
  await phone.select(client);
  await create("acc2", "changed");
  await assert.rejects(phone.transcribe(client, await phone.selected(client), wav));
  assert.equal((await status()).active, undefined);
  await assert.rejects(transcribeDesktop(local, wav));
  assert.deepEqual(sent, ["one", "two", "two"]);
});
