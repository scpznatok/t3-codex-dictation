import gzip
import os
import struct
import subprocess
from pathlib import Path

from asar import digest, expected, root, t3_dir
from bundle import build

APP_SHA = "7f949843f2434a84b143b3c18a49194a20d72a9e9158f119b18f93fc9adce172"


def write_delta(folder, name, result):
    source = (t3_dir / "resources" / f"{name}.asar").read_bytes()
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
    server = write_delta(out, "server", build(offline=False))
    (out / "Version.cs").write_text(
        f'static class Payload {{ public const string App="{APP_SHA}", Original="{expected}", Server="{server}"; }}'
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
            "/resource:build\\server.gz,server",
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
