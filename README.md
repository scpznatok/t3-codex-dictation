<div align="center">
  <img src="assets/icon.svg" width="80" alt="">
  <h1>Codex Dictation for T3 Code on Windows</h1>
  <p><strong>Dictate on your PC or paired phone</strong><br>Use your ChatGPT account through Codex. No API key required</p>
  <p>
    <a href="https://github.com/scpznatok/t3-codex-dictation/releases/latest/download/Codex-Dictation-Setup.exe"><img src="assets/download.svg" width="320" alt="Download the latest version for Windows x64"></a>
  </p>
  <p>
    <img alt="T3 Code 0.1.18" src="https://img.shields.io/badge/T3_Code-0.1.18-5944db">
    <a href="https://github.com/scpznatok/t3-codex-dictation/actions/workflows/windows.yml"><img alt="Windows build and tests" src="https://github.com/scpznatok/t3-codex-dictation/actions/workflows/windows.yml/badge.svg?branch=main&amp;event=push"></a>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-238663"></a>
  </p>
  <p><a href="#install">1. Install</a> · <a href="#set-up-voice-on-your-pc">2. Enable on PC</a> · <a href="#phone-dictation-experimental">3. Phone Dictation</a> · <a href="#troubleshooting">Help</a> · <a href="#build-from-source">Build</a></p>
</div>

## Install

You need [T3 Code 0.1.18 for Windows x64](https://github.com/pingdotgg/t3code/releases/tag/v0.1.18) and a ChatGPT account. Install the add-on **only on the PC**, even if you plan to dictate on your phone.

1. [Download Codex Dictation Setup](https://github.com/scpznatok/t3-codex-dictation/releases/latest/download/Codex-Dictation-Setup.exe) and quit T3 Code, including the system tray app
2. Run `Codex-Dictation-Setup.exe` and check the T3 Code folder. The default is `%LOCALAPPDATA%\Programs\t3code`
3. Click **Install** (or **Update**), then **Close** and reopen T3 Code

<img src="docs/screenshots/installer.png" width="460" alt="Windows setup with the T3 Code folder detected and Install available">

> This unofficial add-on modifies T3 Code. When you stop recording, your PC sends the audio to ChatGPT for transcription. [Privacy and signing](SIGNING.md)

## Set up Voice on your PC

**1. Open Settings** using the gear in the bottom-left corner of the T3 Code sidebar

![Settings gear at the bottom of the sidebar](docs/screenshots/pc-settings.png)

**2. Select Voice** in the left sidebar. Under **Transcription**, open the **Transcribe with** dropdown on the right

![Voice in the sidebar and the Transcribe with dropdown](docs/screenshots/pc-voice.png)

**3. Choose Codex Dictation** in the **Cloud via** section for your PC. No model download is needed

![Codex Dictation in the Transcribe with menu](docs/screenshots/pc-menu.png)

**4. Choose your ChatGPT account** and click **Use account**. If your account is missing, click **Sign in with another account**, finish in your browser and return to the picker

<img src="docs/screenshots/account.png" width="360" alt="Account selector and Use account button with Phone Dictation off">

**5. Open a chat** and click the microphone next to Send. Speak, stop recording and review the text before sending

![Start voice input next to the Send button](docs/screenshots/pc-mic.png)

## Phone Dictation (experimental)

### On your PC

Keep T3 Code running. If your phone isn't paired yet, open **Settings → Sharing & access** on the PC and connect your phone first.

**1. Go to Settings → Voice** and click the **key icon** next to Codex Dictation

![Key icon next to Codex Dictation in Voice settings](docs/screenshots/pc-key.png)

**2. Turn on Phone Dictation** and click **Save and open guide**. To reopen it later, click **How to set up your phone**

<img src="docs/screenshots/pc-phone.png" width="360" alt="Phone Dictation enabled and Save and open guide highlighted">

All paired clients with control access can now select this model. Use a trusted connection. To revoke access, turn off **Phone Dictation** and click **Use account**.

### On your phone

Open T3 Code on your phone. These screenshots show an iPhone. **My PC** stands for your computer’s name. Android is unverified.

| 1. Open Settings | 2. Open Voice | 3. Select your PC |
| --- | --- | --- |
| Tap the gear in the bottom-right corner | Tap **Voice** next to the microphone icon | Turn on **Enable dictation** and choose your PC under **Transcribe on** |
| ![Settings gear](docs/screenshots/phone-1.jpg) | ![Voice in Settings](docs/screenshots/phone-2.jpg) | ![My PC under Transcribe on](docs/screenshots/phone-3.jpg) |

| 4. Confirm the connection | 5. Open the model list |
| --- | --- |
| Check the PC name and tap **Use environment** | Tap the current model below your PC, such as **Parakeet Ultra**. Leave **Raw audio** off |
| <img src="docs/screenshots/phone-4.jpg" alt="Use environment confirmation" width="260"> | <img src="docs/screenshots/phone-5.jpg" alt="Current transcription model" width="260"> |

| 6. Select Codex Dictation | 7. Test dictation |
| --- | --- |
| Search for **Codex** and tap **Codex Dictation (ChatGPT Cloud)** | Look for **Ready** and your PC name. Open a chat, tap the microphone and speak. Stop recording to start transcription |
| <img src="docs/screenshots/phone-6.jpg" alt="Search field and Codex Dictation model" width="260"> | <img src="docs/screenshots/phone-7.jpg" alt="Ready on My PC" width="260"> |

The PC remembers Codex Dictation across restarts. It stores a hash of the device key fingerprint or, if unavailable, the session ID in `selection.json`. If the key changes or a session without a device key ends, select Codex Dictation again. Choosing a local model clears the choice for that connection. Switching accounts or disabling Phone Dictation clears all saved choices.

## Accounts and privacy

- Use the key icon in **Settings → Voice** to switch accounts for all chats on this PC. Profile names come from **Settings → Providers**
- To stop a pending sign-in, click **Cancel** or press **Esc** in T3 Code. Closing the browser tab alone leaves the request open
- Speech language is detected automatically. The installer, account picker and phone guide support English and Ukrainian
- This independent project is unaffiliated with OpenAI and T3 Code. It uses an unofficial ChatGPT endpoint that may change or stop working
- The local adapter looks for file-based ChatGPT sessions in `%USERPROFILE%\.codex` and `%USERPROFILE%\.codex-t3\acc*` folders with numeric suffixes
- **Sign in with another account** launches the supported T3-managed Codex CLI 0.180.0 build. The CLI stores that separate session under `%LOCALAPPDATA%\CodexDictation\login`
- The picker receives profile labels and hashed account IDs. The local server reads the selected session to authenticate transcription requests. It saves the selection in `%LOCALAPPDATA%\CodexDictation\selection.json`
- If the selected profile changes accounts, select it again before dictating. Only the local desktop can configure the account or enable remote access

## Update or uninstall

Setup checks the desktop files against known hashes before rebuilding `resources\server.asar`. Keep the backup `server.asar.codex-dictation.original` and integrity record `server.asar.codex-dictation.receipt` beside it for updates and removal.

| Goal | Steps |
| --- | --- |
| Update the add-on | Quit T3 Code and run the newer installer. Choose **Update** if it recognizes the previous patch |
| Remove the add-on | Select another transcription provider first. Quit T3 Code and choose **Uninstall** in the current setup, even when **Update** is available |
| Update T3 Code | Remove the add-on first. Check that the new desktop build is supported before reinstalling |

For additional T3 Code builds, backup filenames include the desktop version. Removing Dictation leaves local Codex sessions and the saved account choice on disk.

### Using T3 Usage Indicator

On T3 Code 0.1.18, this build and T3 Usage Indicator 0.2.0 support independent updates. Each works alone. Install either first and use each setup only for its own add-on. Close T3 Code and use the same Windows account for both setups.

Use the new setups to migrate recognized legacy files in either order. Avoid running older installers after migration. If Indicator 0.1.0 backed up a modified archive, remove it with its own setup before migrating.

Keep each add-on's .original backup and .receipt file beside server.asar. Windows DPAPI protects the receipts for the current user. They identify local file sets and do not certify the publisher. Removing one add-on preserves the other. Removing both restores the original archive. If Windows blocks replacement, close the application holding the file and retry with the same setup.

## Compatibility

| T3 Code desktop | Windows x64 | Status |
| --- | --- | --- |
| 0.1.18 | Official installer | Supported |
| Other versions | Pending verification | Do not force installation |

[Compatibility checks](https://github.com/scpznatok/t3-codex-dictation/actions/workflows/compatibility.yml) look for a new stable T3 Code release hourly. A successful check prepares a private draft for review. A failed build opens one issue per version. A maintainer can rerun the check manually after a fix. A renamed bundle is accepted only if the expected content matches uniquely.

A T3 Code update may overwrite the patch. Remove the add-on before upgrading when possible. Once your version is supported, run the matching setup again. Never restore a backup from a different T3 Code version.

[Code signing policy](SIGNING.md) | [Privacy](SIGNING.md#privacy)

## Verify a download

Use [GitHub CLI](https://cli.github.com/) to check the downloaded file against the build attestation. From the folder containing the installer, run

```powershell
gh attestation verify .\Codex-Dictation-Setup.exe --repo scpznatok/t3-codex-dictation --deny-self-hosted-runners
```

The [Windows workflow](.github/workflows/windows.yml) checks the official T3 Code download against a pinned SHA-256, builds the installer, tests installation and removal, then exercises Voice with simulated accounts. Release builds receive a GitHub attestation. Windows may still display a warning because the installer has no Authenticode signature.

For v1.0.0, the workflow on `main` checks out the original [release commit](https://github.com/scpznatok/t3-codex-dictation/commit/7a44fca31b5b43c8ab8c9fe7747d3d857905a414). Pushing a version tag such as `v1.1.1` publishes the tagged source as a Windows release after tests and attestation succeed. Scheduled compatibility checks still require manual publication.

## Build from source

![C# and WPF](https://img.shields.io/badge/C%23-WPF-512BD4?logo=dotnet&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-242424?logo=javascript)
![Node.js](https://img.shields.io/badge/Node.js-285A35?logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-306998?logo=python&logoColor=white)

The Windows installer uses C# and WPF. JavaScript integrates the account picker and transcription adapter into T3 Code. Python builds the archive patch and invokes the .NET Framework compiler.

The tested setup uses Windows x64, Python 3.11, Node.js 24 with npm, Git and the 64-bit .NET Framework 4.x compiler with WPF. Use a clean copy of the supported T3 Code installation, including its unpacked resources.

```powershell
git clone https://github.com/scpznatok/t3-codex-dictation.git
Set-Location t3-codex-dictation
$env:T3_CODE_DIR = 'C:\path\to\clean\t3code'
npm ci --ignore-scripts
npm test
npm run build
```

Replace the example path with the folder containing `T3 Code (Beta).exe`. Without `T3_CODE_DIR`, the build reads `vendor\t3code` in the repository. The build writes an unsigned installer to `dist\Codex Dictation Setup.exe` and does not install it.

### Verify a build

Run these commands in the same PowerShell session. The installer test uses disposable copies. The Voice test uses Chromium and a test profile with simulated transcription, so it does not verify live ChatGPT access.

```powershell
npm run test:installer
npx playwright install chromium
npm run test:smoke
```

To test an upgrade, run `.\tests\setup.test.ps1 -PreviousArchive 'C:\path\to\previously-patched\server.asar'`. After editing [the SVG logo](assets/icon.svg), run `npm run icon` with Chromium installed, then rebuild.

The overlay v1 build uses only the clean desktop and Dictation sources. The installer embeds four header templates and eight Dictation files. It preserves the verified base payload and any installed Indicator files. Content changes within existing slots need no coordination. Changing paths, order, ownership or the T3 layout requires a schema review.

Run the standalone integrity tests on a clean test copy. For optional integration tests, pass trusted installer paths. Use -NextDictation with another overlay installer containing different Voice bytes to test interrupted updates. The script loads the .NET assemblies and calls Detect and Apply on disposable copies. Chromium uses simulated limits.

~~~powershell
powershell -NoProfile -File tests/overlay.test.ps1
powershell -NoProfile -File tests/indicator.test.ps1 -IndicatorSetup $env:INDICATOR_SETUP -Smoke
powershell -NoProfile -File tests/indicator.test.ps1 -IndicatorSetup $env:INDICATOR_SETUP -LegacyDictation $env:DICTATION_111 -Indicator011 $env:INDICATOR_011 -Indicator012 $env:INDICATOR_012 -RandomSteps 28
~~~

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Setup says T3 Code is running | Quit from the system tray and retry |
| Files do not match | Check the desktop version and whether another patch changed the archive. Keep the original backup intact |
| No accounts appear | Open Voice on the local desktop and sign in to Codex with ChatGPT. API-key profiles are excluded |
| Browser sign-in fails | Check the T3-managed CLI version or select an existing file-based Codex session |
| Phone cannot find Codex | Save **Phone Dictation** on the PC, select that PC under **Transcribe on** and search the model list, not **Cloud providers** |
| Dictation stops working | Check that your Codex session is current, then reselect the account. The unofficial endpoint can also change |

When [reporting an issue](https://github.com/scpznatok/t3-codex-dictation/issues), include your desktop version, the action that failed and the visible error. Remove account names and local paths from screenshots. Never attach credentials, session files or recordings.

## License

[MIT](LICENSE) for the add-on. See [third-party notices](THIRD_PARTY_NOTICES.md) for T3 Code.
