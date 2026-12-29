import os
import shutil
import subprocess
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

from asar import archive, digest, expected, root
from bundle import build

if os.environ.get("T3_CANDIDATE_SHA256"):
    expected = os.environ["T3_CANDIDATE_SHA256"]


@contextmanager
def trial():
    tmp = tempfile.mkdtemp(prefix="voice-trial-")
    try:
        yield tmp
    finally:
        deadline = time.monotonic() + 8
        while True:
            try:
                shutil.rmtree(tmp)
                break
            except PermissionError as exc:
                if exc.winerror not in (5, 32) or time.monotonic() >= deadline:
                    raise
                time.sleep(0.2)


def run_trial(offline: bool):
    with trial() as tmp:
        resources = Path(tmp) / "resources"
        resources.mkdir()
        out = resources / "server.asar"
        shutil.copyfile(archive, out)
        shutil.copytree(
            archive.with_suffix(".asar.unpacked"), resources / "server.asar.unpacked"
        )
        if digest(out.read_bytes()) != expected:
            raise RuntimeError("Source mismatch")
        patched = build(offline=offline, checksum=expected)
        stage = resources / "stage.tmp"
        stage.write_bytes(patched)
        os.replace(stage, out)
        if digest(out.read_bytes()) != digest(patched):
            raise RuntimeError("Install mismatch")
        print("Installed in temporary copy", flush=True)
        try:
            subprocess.run(
                [
                    "node",
                    "tests/smoke.cjs",
                    str(out),
                    "patched" if offline else "unbound",
                ],
                check=True,
                cwd=root,
            )
        finally:
            if digest(out.read_bytes()) != digest(patched):
                raise RuntimeError("Unexpected content")
            shutil.copyfile(archive, stage)
            if digest(stage.read_bytes()) != expected:
                raise RuntimeError("Original mismatch")
            os.replace(stage, out)
            print(
                "Rollback SHA-256 matches:",
                digest(out.read_bytes()) == expected,
                flush=True,
            )
        subprocess.run(
            ["node", "tests/smoke.cjs", str(out), "clean"], check=True, cwd=root
        )


if __name__ == "__main__":
    run_trial(offline=False)
    run_trial(offline=True)
