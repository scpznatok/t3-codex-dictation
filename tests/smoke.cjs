const fs = require("fs"),
  path = require("path"),
  { spawn } = require("child_process"),
  net = require("net");
const { chromium } = require("playwright");
const base = fs.mkdtempSync(
  path.join(path.dirname(process.argv[2]), "profile-"),
);
fs.mkdirSync("build", { recursive: true });
const env = {};
for (const k of [
  "SystemRoot",
  "WINDIR",
  "COMSPEC",
  "PATHEXT",
  "PROCESSOR_ARCHITECTURE",
  "NUMBER_OF_PROCESSORS",
  "OS",
])
  env[k] = process.env[k];
for (const k of [
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "TEMP",
  "TMP",
  "CODEX_HOME",
  "T3CODE_HOME",
]) {
  env[k] = path.join(base, k);
  fs.mkdirSync(env[k], { recursive: true });
}
env.HOME = env.USERPROFILE;
Object.assign(env, {
  ELECTRON_RUN_AS_NODE: "1",
  T3CODE_DISABLE_AUTO_UPDATE: "1",
  PATH: env.SystemRoot + "\\System32",
  DO_NOT_TRACK: "1",
});
(async () => {
  const sock = net.createServer();
  await new Promise((resolve) => sock.listen(0, "127.0.0.1", resolve));
  const port = sock.address().port;
  await new Promise((resolve) => sock.close(resolve));
  const url = "http://127.0.0.1:" + port;
  const exe = path.resolve(
    process.env.T3_CODE_DIR || "vendor/t3code",
    "T3 Code (Beta).exe",
  );
  const entry = path.join(process.argv[2], "apps/server/dist/bin.mjs");
  const mode = process.argv[3];
  const patched = mode !== "clean";
  const fixture = mode === "patched";
  const action = "Use account";
  const proc = spawn(
    exe,
    [
      entry,
      "--no-browser",
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--base-dir",
      env.T3CODE_HOME,
    ],
    { env, cwd: base, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let log = "",
    browser;
  for (const s of [proc.stdout, proc.stderr])
    s.on("data", (b) => {
      log += b.toString();
    });
  try {
    const until = Date.now() + 20000;
    let ready = false;
    while (Date.now() < until && proc.exitCode === null) {
      try {
        const r = await fetch(url);
        if (r.ok) {
          ready = true;
          break;
        }
      } catch (e) {
        if (e.cause?.code !== "ECONNREFUSED") throw e;
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    console.log(
      "ready",
      ready,
      "server marker",
      log.includes("VOICE_LAB_SERVER_018"),
    );
    if (!ready || log.includes("VOICE_LAB_SERVER_018") !== fixture)
      throw Error("Server check failed");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({
      colorScheme: "dark",
      viewport: { width: 1300, height: 920 },
    });
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === url ? r.continue() : r.abort(),
    );
    if (mode === "combined") {
      // Mount the shipped component with synthetic limits in the isolated profile.
      await page.route(url + "/**/main-Bg2NIYRp.js", async (route) => {
        const response = await route.fetch();
        const body = await response.text();
        const marker = "var GSe=Promise.all(";
        const wrap = `X$.options.InnerWrap=function TestHost({children}){
          const [node,render]=Z.useState(null);
          window.testRender=render;
          return Q.jsxs(Z.Fragment,{children:[children,node]});
        };`;
        await route.fulfill({ response, body: body.replace(marker, wrap + marker) });
      });
      await page.route(url + "/**/ChatView-C7QGXF8Z.js", async (route) => {
        const response = await route.fetch();
        const fixture = `
          window.showQuota=()=>window.testRender($.jsx("div",{
            style:{position:"fixed",bottom:12,right:60,zIndex:999999},
            children:$.jsx(UsageRings, {
            active:"test", model:"gpt-6", providers:[{
              instanceId:"test", driver:"codex", displayName:"Test account",
              usageLimits:{ windows:[{ kind:"session", id:"5h", label:"5 hours", usedPercent:26 }] }
            }], openLimits:oF, UsageLink:X_
          })}));`;
        await route.fulfill({ response, body: (await response.text()) + "\n" + fixture });
      });
    }
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.name));
    const links = Array.from(
      log.matchAll(/http:\/\/127\.0\.0\.1:\d+[^\s\x1b]*/g),
      (m) => m[0],
    ).filter((x) => x.startsWith(url));

    const pair = links.find((x) => x.length > url.length + 16);
    if (!pair) throw Error("No pairing link");
    await page.goto(pair);
    await page
      .waitForFunction(
        () =>
          document.querySelector('a[href*="settings"]') ||
          document.body.innerText.includes("New thread"),
        null,
        { timeout: 6000 },
      )
      .catch(() => console.log("waiting for setup"));
    await page.goto(url + "/settings/voice");
    if (mode === "combined") {
      await page.evaluate(async () => {
        await import("/assets/main-Bg2NIYRp.js");
        await import("/assets/ChatView-C7QGXF8Z.js");
      });
      await page.waitForFunction(() => window.showQuota && window.testRender);
      await page.evaluate(() => window.showQuota());
      await page.locator(".t3-quota > button").hover();
      await page.locator(".t3-quota [popover]").getByText("74%").waitFor();
      await page.mouse.move(10, 10);
      await page.locator(".t3-quota [popover]").waitFor({ state: "hidden" });
      console.log("Usage Indicator rendered with test limits in Voice");
    }
    await page
      .getByText("Transcribe with", { exact: true })
      .first()
      .waitFor({ timeout: 12000 });
    const button = page
      .locator("button[role=combobox]")
      .filter({ hasText: /\S/ })
      .first();
    await button.click({ timeout: 6000 });
    const test = page.getByText("Codex Dictation", { exact: true });
    await page
      .getByText("OpenAI", { exact: true })
      .first()
      .waitFor({ timeout: 5000 });
    if (patched) {
      await test.waitFor({ timeout: 4000 });
      if (
        !(await test
          .locator("..")
          .locator("img")
          .evaluate(async (img) => {
            await img.decode();
            return img.complete && img.naturalWidth > 0;
          }))
      )
        throw Error("Icon missing");
    } else if (await test.count()) throw Error("Unexpected test option");
    for (const text of [
      "OpenAI",
      "Grok Voice Transcribe",
      "OpenRouter",
      "ElevenLabs",
    ]) {
      if (!(await page.getByText(text, { exact: true }).first().isVisible()))
        throw Error("Missing " + text);
    }
    if (patched)
      await page.screenshot({
        path: "build/voice.png",
        animations: "disabled",
      });
    if (patched) {
      await page.emulateMedia({ colorScheme: "light" });
      await page.screenshot({
        path: "build/voice-light.png",
        animations: "disabled",
      });
      await page.emulateMedia({ colorScheme: "dark" });

      await test.click();
      console.log("dialog opened");
      await page
        .getByRole("button", { name: action })
        .waitFor({ timeout: 3000 });
      await page.getByRole("button", { name: "Cancel" }).focus();
      await page.keyboard.press("Escape");
      await page
        .getByRole("button", { name: action })
        .waitFor({ state: "hidden", timeout: 3000 });
      await button.waitFor({ state: "visible", timeout: 4000 });
      if (!(await test.isVisible())) await button.click();

      await test.click();
      console.log("dialog opened");
      await page
        .getByRole("button", { name: action })
        .waitFor({ timeout: 3000 });
      if (fixture) {
        const picker = page.locator("dialog select");
        const signIn = page.getByRole("button", {
          name: /Sign in with another account/,
        });
        const overlay = page.getByRole("dialog", {
          name: "Continue in your browser",
        });
        for (const viaKey of [false, true]) {
          await signIn.click();
          await overlay.waitFor();
          if (viaKey) await page.keyboard.press("Escape");
          else {
            await page.screenshot({
              path: "build/login.png",
              clip: { x: 400, y: 240, width: 500, height: 440 },
            });
            await overlay.getByRole("button", { name: "Cancel" }).click();
          }
          await overlay.waitFor({ state: "hidden" });
          await signIn.waitFor({ state: "visible" });
        }
        console.log("Browser login cancelled and retried");
        await picker.selectOption({ label: "Codex CLI" });
        await page.getByRole("button", { name: "Switch to Ukrainian" }).click();
        await page
          .getByRole("button", {
            name: "\u0412\u0438\u0431\u0440\u0430\u0442\u0438 \u0430\u043a\u0430\u0443\u043d\u0442",
          })
          .waitFor({ timeout: 3000 });
        await page.screenshot({
          path: "build/setup-uk.png",
          animations: "disabled",
        });
        await page.getByText("English", { exact: true }).last().click();
        await page.screenshot({
          path: "build/setup.png",
          animations: "disabled",
        });
        await page.getByRole("button", { name: action }).click();
        await page
          .getByRole("combobox")
          .filter({ hasText: "Codex Dictation" })
          .first()
          .waitFor({ timeout: 4000 });
        await page.reload();
        await page
          .getByRole("combobox")
          .filter({ hasText: "Codex Dictation" })
          .first()
          .waitFor({ timeout: 5000 });
        console.log("Selection persisted");
        const change = page.getByRole("button", {
          name: "Change ChatGPT account",
        });
        await change.click({ timeout: 4000 });
        await picker
          .locator("option:checked")
          .filter({ hasText: "Codex CLI" })
          .waitFor({ state: "attached", timeout: 3000 });
        const phone = page.getByRole("switch", { name: /Phone Dictation/ });
        if (await phone.isChecked()) throw Error("Phone default must be off");
        const capturePicker = async (state) => {
          for (const colorScheme of ["light", "dark"]) {
            await page.emulateMedia({ colorScheme });
            await page.locator("dialog:open").screenshot({
              path: "build/phone-" + colorScheme + "-" + state + ".png",
              animations: "disabled",
            });
          }
        };
        await capturePicker("off");
        const launch = page.getByRole("button", { name: /Save and open guide/ });
        if (await launch.count()) throw Error("Guide offered when off");
        await phone.focus();
        await page.keyboard.press("Space");
        await phone.evaluate((node) => node.blur());
        await capturePicker("on");
        await launch.click();
        const guide = page.locator("dialog.cd-guide");
        await guide.waitFor({ timeout: 4000 });
        const checkStep = async (index) => {
          await guide.getByText("Step " + index + " of 7").waitFor({ timeout: 2500 });
          await guide.locator("img").evaluate(async (img) => {
            await img.decode();
            if (!img.src.startsWith("data:image/jpeg;") || img.naturalWidth !== 589)
              throw Error("Missing offline screenshot");
          });
        };
        for (let i = 1; i <= 7; i++) {
          await checkStep(i);
          if (i === 7) break;
          await guide.getByRole("button", { name: "Next →" }).click();
        }
        await guide.screenshot({ path: "build/guide-dark.png" });
        await guide.getByRole("button", { name: "Done ✓" }).click();
        await page.getByRole("button", { name: /How to set up your phone/ }).click();
        await checkStep(1);
        await page.keyboard.press("ArrowRight");
        await checkStep(2);
        await page.keyboard.press("ArrowLeft");
        await checkStep(1);
        await page.keyboard.press("Escape");
        await guide.waitFor({ state: "hidden", timeout: 2500 });
        await page.getByRole("button", { name: "Switch to Ukrainian" }).click();
        await page.getByRole("button", { name: /Як налаштувати телефон/ }).click();
        await page.emulateMedia({ colorScheme: "light" });
        await guide.getByRole("button", { name: "Виберіть Codex Dictation" }).click();
        await guide.getByText("Крок 6 з 7").waitFor({ timeout: 3000 });
        await guide.screenshot({ path: "build/guide-light.png" });
        await guide.getByRole("button", { name: "До налаштувань" }).click();
        await page.getByText("English", { exact: true }).last().click();
        await page.emulateMedia({ colorScheme: "dark" });
        console.log("Offline phone guide OK");
        await picker.selectOption({ label: "T3 Code (acc1)" });
        await page.getByRole("button", { name: action }).click();
        await change.click({ timeout: 4000 });
        await picker
          .locator("option:checked")
          .filter({ hasText: "T3 Code (acc1)" })
          .waitFor({ state: "attached", timeout: 3000 });
        if (!(await phone.isChecked())) throw Error("Phone setting lost");
        await page.getByRole("button", { name: "Cancel" }).click();
        await change.click({ timeout: 4000 });
        await picker.waitFor({ state: "visible" });
        await page.mouse.click(24, 90);
        await picker.waitFor({ state: "hidden", timeout: 3000 });
        await change.waitFor({ state: "visible", timeout: 3000 });
        console.log("Account switched and outside click dismissed dialog");
      } else {
        await page.getByText(/Open Voice in the T3 Code desktop app/).waitFor();
        await page.getByRole("button", { name: "Cancel" }).focus();
        await page.keyboard.press("Escape");
      }
      const result = await page.evaluate(async ({ fixture, m4a }) => {
        const options = new TextEncoder().encode(
          JSON.stringify({
            speechLanguage: "auto",
            speechTranslateToEnglish: false,
            speechCustomWords: [],
            speechRemoveFillerWords: false,
            speechSilenceFiltering: true,
          }),
        );
        const body = new Uint8Array(4 + options.length + 32000);
        new DataView(body.buffer).setUint32(
          0,
          0x80000000 + options.length,
          true,
        );
        body.set(options, 4);
        const request = async (path, init) => {
          const res = await fetch("/api/voice/" + path, init);
          if (!res.ok) throw Error(path + " failed " + res.status);
          return path === "models/prepare" ? null : res.json();
        };
        const id = "codex-dictation";
        const list = (await request("models")).models;
        if (list.some((m) => m.id === id) !== fixture)
          throw Error("Unexpected phone model visibility");
        if (fixture) {
          const selected = await request("models/select", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ modelId: id }),
          });
          if (!selected.models.find((m) => m.active && m.id === id))
            throw Error("Phone selection failed");
          const status = await request("status");
          if (status.modelId !== id || status.state !== "ready" || status.supportsStreaming)
            throw Error("Phone status failed");
          await request("models/prepare", { method: "POST" });
          const result = await request("transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body,
          });
          if (result.text !== "Offline WAV received") throw Error("Phone WAV");
          for (const [flag, samples] of [[0, new Uint8Array(64000)], [0x40000000, m4a]]) {
            if (!samples) continue;
            const data = new Uint8Array(4 + options.length + samples.length);
            new DataView(data.buffer).setUint32(0, flag + options.length, true);
            data.set(options, 4);
            data.set(samples, 4 + options.length);
            const reply = await request("transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/octet-stream" },
              body: data,
            });
            if (reply.text !== result.text) throw Error("Phone audio conversion");
          }
        }
        const response = await fetch(
          "/api/voice/cloud/codex-dictation/transcribe",
          {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body,
          },
        );
        const reply = await response.json();
        return {
          status: response.status,
          tested: reply.text === "Offline WAV received",
          denied: !response.ok && reply.reason === "unavailable",
        };
      }, {
        fixture,
        m4a: process.env.DICTATION_TEST_M4A
          ? Array.from(fs.readFileSync(process.env.DICTATION_TEST_M4A))
          : null,
      });
      console.log("Native API", mode, result);
      if (fixture ? !result.tested : !result.denied)
        throw Error("Native transcription route failed");
      if (fixture) {
        await page.getByRole("button", { name: "Change ChatGPT account" }).click();
        await page.getByText("Phone Dictation", { exact: true }).click();
        if (await page.getByRole("switch", { name: "Phone Dictation" }).isChecked())
          throw Error("Phone label did not toggle the switch");
        await page.getByRole("button", { name: action }).click();
        await page.locator("dialog:open").waitFor({ state: "hidden" });
        await page.evaluate(async () => {
          const response = await fetch("/api/voice/models");
          if ((await response.json()).models.some((m) => m.id === "codex-dictation"))
            throw Error("Phone model still offered after revocation");
        });
        console.log("Phone Dictation revoked");
      }
    } else await page.keyboard.press("Escape");
    await page
      .getByText("OpenAI", { exact: true })
      .first()
      .waitFor({ state: "hidden" });
    if (errors.length) throw Error("Page errors: " + errors.join(","));
    console.log("Menu and Escape OK");
  } finally {
    if (browser) await browser.close();
    if (proc.exitCode === null) {
      const closed = require("events").once(proc, "close");
      proc.kill();
      await closed;
    }
  }
})().catch((e) => {
  console.error(
    e.name,
    e.message
      .split("\n")
      .slice(0, 3)
      .join(" ")
      .replace(/http\S+/g, "[local]"),
  );
  process.exitCode = 1;
});
