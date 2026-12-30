<div align="center">
  <img src="assets/icon.svg" width="80" alt="">
  <h1>Codex Dictation for T3 Code on Windows</h1>
  <p><strong>Windows x64 only</strong><br>Dictate in T3 Code using your existing Codex sign-in, with no separate API key</p>
  <p>
    <a href="https://github.com/scpznatok/t3-codex-dictation/releases/latest/download/Codex-Dictation-Setup.exe"><img src="assets/download.svg" width="320" alt="Download the latest version for Windows x64"></a>
  </p>
  <p>
    <img alt="T3 Code 0.1.18" src="https://img.shields.io/badge/T3_Code-0.1.18-5944db">
    <a href="https://github.com/scpznatok/t3-codex-dictation/actions/workflows/windows.yml"><img alt="Windows build and tests" src="https://github.com/scpznatok/t3-codex-dictation/actions/workflows/windows.yml/badge.svg?branch=main&amp;event=push"></a>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-238663"></a>
  </p>
  <p><a href="#install">Install</a> &nbsp; / &nbsp; <a href="#set-up-voice">Set up Voice</a> &nbsp; / &nbsp; <a href="#build-from-source">Build</a> &nbsp; / &nbsp; <a href="#troubleshooting">Troubleshooting</a></p>
</div>

<table>
  <tr>
    <td width="55%" align="center"><img src="docs/screenshots/installer.png" alt="Windows installer with the T3 Code folder selected"></td>
    <td width="45%" align="center"><img src="docs/screenshots/account.png" alt="Codex Dictation account picker in Voice settings"></td>
  </tr>
</table>

Codex Dictation adds a provider to the existing **Transcribe with** menu. Use the microphone you already have in T3 Code, speak in your preferred language, then review the transcript in the composer before sending it.

> [!IMPORTANT]
> This independent project is unaffiliated with OpenAI and T3 Code. It modifies the desktop installation and uses an unofficial ChatGPT transcription endpoint. When you stop recording, the audio goes to ChatGPT. Access can change or stop working.

## Install

You need the supported **T3 Code 0.1.18 Windows x64** desktop build and a ChatGPT account signed in through Codex. The installer checks the application files against known hashes. Other builds are unsupported even if the version number matches.

1. [Download the Windows x64 installer](https://github.com/scpznatok/t3-codex-dictation/releases/latest/download/Codex-Dictation-Setup.exe) or [build it from source](#build-from-source)
2. Quit T3 Code completely, including its system tray process
3. Run the downloaded installer and check the folder. The default is `%LOCALAPPDATA%\Programs\t3code`
4. Click **Install**, then **Close** and start T3 Code normally

On T3 Code 0.1.18, setup rebuilds `resources\server.asar` and stores a clean backup and a local integrity record beside it. Keep both `server.asar.codex-dictation.original` and `server.asar.codex-dictation.receipt` for updates and removal.

## Set up Voice

1. Open **Settings > Voice** in the local desktop app
2. Under **Transcribe with**, select **Codex Dictation** on your computer
3. Pick a ChatGPT account and click **Use account**
4. Open a chat, click the microphone, speak, then stop recording

Use the key icon beside the provider to switch accounts. The choice applies across chats on this computer. Matching profiles use the names from **Settings > Providers**.

**Changed your mind during sign-in?** Click **Cancel** or press **Esc** in the browser sign-in prompt. This stops the pending sign-in and returns you to the account picker. Closing the browser tab alone does not cancel the request.

**Language** is automatic for speech. The installer and account picker each have an English/Ukrainian interface switch. Changing the interface language has no effect on recognition.

### Phone Dictation (experimental)

On Windows, open **Settings > Voice > Codex Dictation**, select your ChatGPT account and turn on **Phone Dictation**. Click **Save and open guide** to follow the steps in English or Ukrainian, or **Use account** to save and close. To reopen the guide, click the key icon beside Codex Dictation and choose **How to set up your phone**.

Keep T3 Code running on the PC. If you haven't paired your phone yet, open **Settings > Sharing & access** on the PC first.

<details>
<summary><strong>Set up your phone in 7 steps · View screenshots</strong></summary>

The screenshots show an iPhone. Android layouts may differ. Tap any screenshot to enlarge it.

| 1. Open Settings | 2. Open Voice | 3. Select your computer |
| --- | --- | --- |
| In T3 Code on your iPhone or Android device, tap the gear icon in the bottom-right corner | Find **Voice** with the microphone icon and tap it | Turn on **Enable dictation**<br><br>Under **Transcribe on**, select your computer. In this example, it’s called **My PC** |
| [![Settings gear in the bottom bar](docs/screenshots/phone-1.jpg)](docs/screenshots/phone-1.jpg) | [![Voice in Settings](docs/screenshots/phone-2.jpg)](docs/screenshots/phone-2.jpg) | [![My PC under Transcribe on](docs/screenshots/phone-3.jpg)](docs/screenshots/phone-3.jpg) |

| 4. Confirm the connection | 5. Open the model list |
| --- | --- |
| Check your computer’s name and tap **Use environment** | Tap the currently selected model below your computer’s name. In this example, it’s **Parakeet Ultra**<br><br>Leave **Raw audio** turned off |
| [<img src="docs/screenshots/phone-4.jpg" alt="Use environment confirmation" width="260">](docs/screenshots/phone-4.jpg) | [<img src="docs/screenshots/phone-5.jpg" alt="Current model below My PC" width="260">](docs/screenshots/phone-5.jpg) |

| 6. Select Codex Dictation | 7. Test dictation |
| --- | --- |
| 1. Type **Codex** in the search bar<br><br>2. Tap **Codex Dictation (ChatGPT Cloud)** when it appears | Make sure **Ready** appears below **Codex Dictation (ChatGPT Cloud)** along with your computer’s name<br><br>You’re all set. Open a chat, tap the microphone and try dictating<br><br>Transcription starts only after you stop recording |
| [<img src="docs/screenshots/phone-6.jpg" alt="Search for Codex and tap the model" width="260">](docs/screenshots/phone-6.jpg) | [<img src="docs/screenshots/phone-7.jpg" alt="Ready on My PC below Codex Dictation" width="260">](docs/screenshots/phone-7.jpg) |

</details>

The PC must remain online. This virtual entry appears alongside local models, but sends audio to ChatGPT through the PC. Use a trusted connection. Enabling it allows **all paired clients with control access** to select it. The choice applies to that session only. Select it again after restarting the server, changing accounts or reconnecting with a new session. Turn off **Phone Dictation** and save to revoke access.

Dictation has been confirmed on an iPhone connected to a Windows PC. Android has not been verified.

### Accounts and privacy

- The local adapter looks for file-based ChatGPT sessions in `%USERPROFILE%\.codex` and `%USERPROFILE%\.codex-t3\acc*` folders with numeric suffixes
- **Sign in with another account** launches the supported T3-managed Codex CLI 0.180.0 build. The CLI stores that separate session under `%LOCALAPPDATA%\CodexDictation\login`
- The picker receives profile labels and hashed account IDs. The local server reads the selected session to authenticate transcription requests. It saves the selection in `%LOCALAPPDATA%\CodexDictation\selection.json`
- If the selected profile changes accounts, select it again before dictating. Only the local desktop can configure the account or enable remote access

## Update or uninstall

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
| Dictation stops working | Check that your Codex session is current, then reselect the account. The unofficial endpoint can also change |

When [reporting an issue](https://github.com/scpznatok/t3-codex-dictation/issues), include your desktop version, the action that failed and the visible error. Remove account names and local paths from screenshots. Never attach credentials, session files or recordings.

## License

[MIT](LICENSE) for the add-on. See [third-party notices](THIRD_PARTY_NOTICES.md) for T3 Code.
