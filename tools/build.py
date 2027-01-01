import copy
import gzip
import json
import os
import re
import struct
import subprocess
from pathlib import Path

from asar import Archive, digest, expected, root, t3_dir
from bundle import build
from patches import ASSETS, BASE, changes

APP_SHA = "7f949843f2434a84b143b3c18a49194a20d72a9e9158f119b18f93fc9adce172"


EXE_SHA = "9ddc9f4131ede8045868d3e3741e9d4039fbe894c7219f7ea5468bd6e1f03233"

VOICE = [
    ASSETS + "_chat.settings.voice--Uqj1x9e.js",
    ASSETS + "ownerWindow-yERPV0Qm.js",
    BASE + "settings-BKXS4M28.mjs",
    BASE + "server.mjs",
    BASE + "accounts.mjs",
    BASE + "transcribe.mjs",
    ASSETS + "codex-lab.js",
    ASSETS + "codex-dictation.svg",
]
INDICATOR = [ASSETS + "ChatView-C7QGXF8Z.js", ASSETS + "usage-indicator.js", ASSETS + "usage-windows.js"]


def template(tree: dict, mask: int) -> bytes:
    # Only the eleven owned file nodes are variable. Everything else is literal.
    result = copy.deepcopy(tree)
    for index, path in enumerate(VOICE + INDICATOR):
        if not mask & (1 if index < len(VOICE) else 2):
            continue
        node = result
        *folders, name = path.split("/")
        for folder in folders:
            node = node["files"][folder]
        node["files"][name] = f"@slot{index}@"
    return json.dumps(result, separators=(",", ":"), ensure_ascii=False).encode()


def write_overlay(out: Path, source: Path) -> tuple[int, str]:
    base = Archive(source.read_bytes())
    slots = list(changes(base, offline=False))
    if [path for path, _ in slots] != VOICE:
        raise ValueError("Unexpected Dictation file ownership or ordering")
    if not all(blob for _, blob in slots) or sum(len(blob) for _, blob in slots) > 64 * 1024**2:
        raise ValueError("Invalid overlay size")
    with gzip.GzipFile(filename=str(out / "overlay.gz"), mode="wb", mtime=0) as stream:
        for data in [*(template(base.tree, mask) for mask in range(4)),
                     *(blob for _, blob in slots)]:
            stream.write(struct.pack("<i", len(data)))
            stream.write(data)
    return len(base.payload), digest(base.payload)


def targets():
    yield "0.1.18", t3_dir, expected
    version = os.environ.get("T3_CANDIDATE_VERSION")
    if version:
        if (
            not re.fullmatch(r"[0-9]+[.][0-9]+[.][0-9]+", version)
            or version == "0.1.18"
        ):
            raise ValueError("Invalid candidate version")
        yield (
            version,
            Path(os.environ["T3_CANDIDATE_DIR"]),
            os.environ["T3_CANDIDATE_SHA256"],
        )


def write_delta(folder, name, result, source_dir):
    source = (source_dir / "resources/server.asar").read_bytes()
    offset = lambda data: struct.unpack_from("<I", data, 4)[0] + 8
    payload = source[offset(source) :]
    start = offset(result)
    if result[start : start + len(payload)] != payload:
        raise ValueError("Cannot create append-only patch")
    with gzip.open(folder / f"{name}.gz", "wb") as stream:
        stream.write(struct.pack("<III", start, offset(source), len(payload)))
        stream.write(result[:start])
        stream.write(result[start + len(payload) :])
    return digest(result)


def package():
    out = root / "build"
    out.mkdir(exist_ok=True)
    (root / "dist").mkdir(exist_ok=True)
    resources = []
    rows = []
    for index, (version, folder, checksum) in enumerate(targets()):
        name = f"server{index}"
        exe = digest((folder / "T3 Code (Beta).exe").read_bytes())
        app = digest((folder / "resources/app.asar").read_bytes())
        if index == 0:
            if app != APP_SHA or exe != EXE_SHA:
                raise ValueError("Unexpected T3 Code desktop files")
            length, base_hash = write_overlay(out, folder / "resources/server.asar")
            resources.append(f"/resource:{out / 'overlay.gz'},overlay")
            continue
        result = build(
            offline=False, source=folder / "resources/server.asar", checksum=checksum
        )
        server = write_delta(out, name, result, folder)
        rows.append(
            f'new Target("{version}", "{exe}", "{app}", "{checksum}", "{server}", "{name}")'
        )
        resources.append(f"/resource:{out / name}.gz,{name}")
    version = os.environ.get("DICTATION_VERSION", "1.3.1")
    if not re.fullmatch(r"[0-9]+[.][0-9]+[.][0-9]+", version):
        raise ValueError("Invalid product version")
    (out / "Version.cs").write_text(
        'using System.Reflection;\n[assembly: AssemblyProduct("Codex Dictation")]\n'
        '[assembly: AssemblyTitle("Codex Dictation")]\n'
        f'[assembly: AssemblyVersion("{version}.0")]\n[assembly: AssemblyFileVersion("{version}.0")]\n'
        'static class Payload {\n'
        f' public const string Exe="{EXE_SHA}", App="{APP_SHA}", Clean="{expected}";\n'
        f' public const int Owner=1, Length={length};\n'
        f' public const string BaseHash="{base_hash}";\n'
        " public static readonly Target[] Candidates = {"
        + ", ".join(rows)
        + "}; }"
    )
    csc = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    subprocess.run(
        [
            str(csc),
            "/nologo",
            "/target:winexe",
            "/optimize+",
            "/codepage:65001",
            "/win32icon:assets\\icon.ico",
            "/out:dist\\Codex Dictation Setup.exe",
            *resources,
            "src\\installer\\Overlay.cs",
            "/reference:System.Security.dll",
            "build\\Version.cs",
            "/resource:src\\installer\\Setup.xaml,layout",
            "/resource:assets\\icon.ico,logo",
            "/reference:System.Xaml.dll",
            *(
                f"/reference:{csc.parent / 'WPF' / lib}.dll"
                for lib in ("PresentationCore", "PresentationFramework", "WindowsBase")
            ),
            "src\\installer\\Setup.cs",
            "src\\installer\\Installer.cs",
        ],
        cwd=root,
        check=True,
    )


if __name__ == "__main__":
    package()
