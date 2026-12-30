# Code signing policy

Codex Dictation is currently **unsigned on Windows**. GitHub build attestations let users verify the origin of the installer. They do not provide an Authenticode signature. No certificate provider has approved this project.

## Responsibility

[scpznatok](https://github.com/scpznatok) maintains the repository, reviews external contributions and approves releases. Any future certificate signing request requires manual approval by the maintainer. A successful automated test run alone does not authorize signing.

## Scope

The only candidate for signing is the Codex Dictation Windows installer. It contains a patch generated from the official T3 Code distribution, including modified portions of its JavaScript. The installer verifies the target files, backs up the server archive and replaces it. It does not sign T3 Code, Codex CLI or their binaries. See [third-party notices](THIRD_PARTY_NOTICES.md).

## Privacy

- The installer runs locally. It reads installation paths and files to check compatibility and does not upload them
- When the desktop user opens Voice, the adapter checks local file-based Codex profiles. The account picker receives display labels and hashed identifiers. The selection is stored under `%LOCALAPPDATA%\CodexDictation`
- Choosing a separate sign-in launches the verified Codex CLI and opens the browser for ChatGPT authentication. The CLI stores this session in the local `login` subdirectory
- Dictation is optional. When you select Codex Dictation and stop recording, the adapter sends the audio and authentication headers to ChatGPT for transcription. The transcript returns to the T3 Code composer. See [OpenAI's privacy policy](https://openai.com/policies/privacy-policy/)
- The add-on does not operate a separate transcription server or add analytics. T3 Code and Codex may have their own network activity
- Phone Dictation is off by default. When enabled, authorized T3 clients with control access can select a virtual model and send recordings through the PC to ChatGPT. The PC keeps the credentials. Disable the option in the desktop account picker to revoke access
- Choose a different transcription provider to stop using the adapter. Uninstall preserves supported Usage Indicator installations and leaves local session files in place

Use the [installation and removal instructions](README.md#update-or-uninstall) and [verification guide](README.md#verify-a-download) before installing a downloaded build.
