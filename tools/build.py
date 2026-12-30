import gzip
import json
import os
import re
import struct
import subprocess
from pathlib import Path

from asar import digest, expected, root, t3_dir
from bundle import build

APP_SHA = "7f949843f2434a84b143b3c18a49194a20d72a9e9158f119b18f93fc9adce172"


EXE_SHA = "9ddc9f4131ede8045868d3e3741e9d4039fbe894c7219f7ea5468bd6e1f03233"
INDICATOR_SHA = "929a5d04253a2d7ec777250ab8bc9b97c9c4a4feb60505abc3ee127451d8a71b"


def indicator_pairs(out: Path, resources: list[str], server: str) -> list[str]:
    folder = root / "compatibility/indicator-0.1.1"
    raw = (folder / "compatibility.json").read_bytes()
    if digest(raw) != INDICATOR_SHA:
        raise ValueError("Unexpected Indicator manifest")
    manifest = json.loads(raw)
    if (manifest["exe"], manifest["app"], manifest["clean"]) != (EXE_SHA, APP_SHA, expected):
        raise ValueError("Indicator desktop mismatch")
    pairs = []
    for row in manifest["targets"]:
        name = row["resource"]
        delta = (folder / f"{name}.gz").read_bytes()
        if digest(delta) != row["delta"]:
            raise ValueError(f"Indicator delta mismatch: {name}")
        # Old combinations are detection-only. Never install an older Dictation.
        if row["original"] in (expected, server):
            path = out / f"indicator-{name}.gz"
            path.write_bytes(delta)
            resources.append(f"/resource:{path},indicator-{name}")
        pairs.append(
            f'new IndicatorPair("{row["original"]}", "{row["indicator"]}", "indicator-{name}")'
        )
    return pairs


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
        if index == 0 and (app != APP_SHA or exe != EXE_SHA):
            raise ValueError("Unexpected T3 Code desktop files")
        result = build(
            offline=False, source=folder / "resources/server.asar", checksum=checksum
        )
        server = write_delta(out, name, result, folder)
        if index == 0:
            pairs = indicator_pairs(out, resources, server)
        rows.append(
            f'new Target("{version}", "{exe}", "{app}", "{checksum}", "{server}", "{name}")'
        )
        resources.append(f"/resource:{out / name}.gz,{name}")
    version = os.environ.get("DICTATION_VERSION", "1.1.0")
    if not re.fullmatch(r"[0-9]+[.][0-9]+[.][0-9]+", version):
        raise ValueError("Invalid product version")
    (out / "Version.cs").write_text(
        'using System.Reflection;\n[assembly: AssemblyProduct("Codex Dictation")]\n'
        '[assembly: AssemblyTitle("Codex Dictation")]\n'
        f'[assembly: AssemblyVersion("{version}.0")]\n[assembly: AssemblyFileVersion("{version}.0")]\n'
        "static class Payload { public static readonly Target[] Targets = {"
        + ", ".join(rows)
        + "}; public static readonly IndicatorPair[] Pairs = {"
        + ", ".join(pairs)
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
