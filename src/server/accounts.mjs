import { homedir } from "node:os";
import { createPhone } from "./phone.mjs";
import { join, normalize } from "node:path";
import { mkdir, readFile, rename, writeFile, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID, createHash } from "node:crypto";
import {
  profileHeaders,
  accountFingerprint,
  transcribeWav,
} from "./transcribe.mjs";

const user = homedir();
const state = join(process.env.LOCALAPPDATA || user, "CodexDictation");
const selection = join(state, "selection.json");
const cliRoot = join(user, ".t3", "tools", "codex");
const supportedCli = new Map([
  [
    "0.180.0",
    "1ced3037c27ab68bd7e53e7ef5801293fea743ec7474b6318d2788c8d0bbf9a2",
  ],
]);

async function findCli(signal) {
  const active = (await json(join(cliRoot, "active.json")))?.version;
  for (const version of new Set([active, ...supportedCli.keys()])) {
    if (!supportedCli.has(version)) continue;
    const file = join(cliRoot, version, "bin", "codex.exe");
    try {
      const hash = createHash("sha256")
        .update(await readFile(file, { signal }))
        .digest("hex");
      if (hash === supportedCli.get(version)) return file;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw Error("No verified Codex CLI");
}
let login;
let configuring = false;
let uploading = 0;

async function json(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (
      ["ENOENT", "EACCES"].includes(error.code) ||
      error instanceof SyntaxError
    )
      return null;
    throw error;
  }
}

async function profiles() {
  const homes = [
    [join(user, ".codex"), "Codex CLI"],
    [join(state, "login"), "ChatGPT"],
  ];
  const base = join(user, ".codex-t3");
  const folders = await readdir(base, { withFileTypes: true }).catch(
    (error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  for (const dir of folders)
    if (dir.isDirectory() && /^acc\d+$/.test(dir.name))
      homes.unshift([join(base, dir.name), "T3 Code (" + dir.name + ")"]);
  const list = [];
  for (const [home, name] of homes) {
    const profile = await json(join(home, "auth.json"));
    if (!profile) continue;
    let headers;
    try {
      headers = profileHeaders(profile);
    } catch {
      continue;
    }
    const id = accountFingerprint(headers["ChatGPT-Account-Id"]);
    if (!list.some((p) => p.id === id)) list.push({ id, home, name });
  }
  return list;
}

function homeKey(path) {
  return normalize(path)
    .replace(/[\\/]+$/, "")
    .toLowerCase();
}

async function accountLabels(profiles) {
  const settings = await json(join(user, ".t3", "userdata", "settings.json"));
  const providers = Object.values(settings?.providerInstances ?? {});
  const labels = new Map();
  for (const provider of providers) {
    const home = provider?.config?.homePath;
    const label = provider?.displayName;
    if (
      provider?.driver !== "codex" ||
      provider.enabled === false ||
      typeof home !== "string" ||
      typeof label !== "string" ||
      !label.trim()
    )
      continue;
    labels.set(homeKey(home.replace(/^~(?=[\\/])/, () => user)), label.trim());
  }
  return profiles.map(({ id, name, home }) => ({
    id,
    name: labels.get(homeKey(home)) ?? name,
  }));
}

export async function accountStatus(subject) {
  if (subject !== "desktop-bootstrap") return { "codex-dictation": false };
  const all = await profiles();
  const saved = await json(selection);
  const active = all.find((p) => p.id === saved?.id && p.name === saved.name);
  return {
    "codex-dictation": !!active,
    dictationProfiles: JSON.stringify({
      active: active?.id,
      phone: !!active && !!saved.phoneGrant,
      accounts: await accountLabels(all),
    }),
  };
}

// Serialize account changes and phone choices so a stale write cannot restore a revoked grant.
let pendingWrite = Promise.resolve();
async function updateSelection(change) {
  const previousWrite = pendingWrite;
  let release;
  pendingWrite = new Promise((resolve) => { release = resolve; });
  try {
    await previousWrite;
    const next = change(await json(selection));
    if (!next) return;
    const temp = selection + "." + randomUUID();
    await writeFile(temp, JSON.stringify(next), { flag: "wx", mode: 0o600 });
    await rename(temp, selection);
  } finally {
    release();
  }
}

export async function configure(subject, id) {
  if (subject !== "desktop-bootstrap") throw Error("Unavailable");
  if (id?.startsWith("cancel:")) {
    if (login?.id !== id.slice(7)) throw Error("Unknown login");
    login.controller.abort();
    return;
  }
  if (configuring || uploading) throw Error("Unavailable");
  configuring = true;
  if (/^login:[a-f0-9-]{36}$/.test(id))
    login = { id: id.slice(6), controller: new AbortController() };
  try {
    await mkdir(state, { recursive: true });
    if (login) {
      const { signal } = login.controller;
      const home = join(state, "login");
      await mkdir(home, { recursive: true });
      const cli = await findCli(signal);
      signal.throwIfAborted();
      await promisify(execFile)(cli, ["login"], {
        signal,
        cwd: home,
        windowsHide: true,
        timeout: 120000,
        env: { ...process.env, CODEX_HOME: home },
      });

      return;
    }
    const phoneEnabled = id?.startsWith("phone:");
    if (phoneEnabled) id = id.slice(6);
    const selected = (await profiles()).find((p) => p.id === id);
    if (!selected || uploading) throw Error("Profile changed");
    await updateSelection((previous) => {
      const next = { id, name: selected.name };
      if (!phoneEnabled) return next;
      if (previous?.id === id && previous.name === selected.name && previous.phoneGrant)
        return previous;
      return { ...next, phoneGrant: randomUUID() };
    });
  } catch (error) {
    if (!login?.controller.signal.aborted || error.name !== "AbortError")
      throw error;
  } finally {
    login = undefined;
    configuring = false;
  }
}

export async function transcribeDesktop(subject, audio, signal) {
  if (subject !== "desktop-bootstrap" || configuring)
    throw Error("Local desktop authorization required");
  return upload(audio, signal);
}

export const phone = createPhone(() => json(selection), updateSelection, upload);

async function upload(audio, signal, grant) {
  if (configuring) throw Error("Unavailable");
  uploading++;
  try {
    const saved = await json(selection);
    if (grant !== undefined && saved?.phoneGrant !== grant)
      throw Error("Phone Dictation unavailable");
    const profile = (await profiles()).find(
      (p) => p.id === saved?.id && p.name === saved.name,
    );
    if (!profile) throw Error("Profile not selected");
    return await transcribeWav(
      Buffer.from(audio),
      signal,
      profile.id,
      profile.home,
    );
  } finally {
    uploading--;
  }
}
