"""Create an inert, previously unseen peer file set in a disposable test folder."""

import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from asar import Archive, BLOCK_SIZE, digest
from build import INDICATOR


def create(clean: Path, destination: Path) -> str:
    archive = Archive(clean.read_bytes())
    identity = bytearray()
    for index, path in enumerate(INDICATOR):
        data = b"// fixture " + path.encode()
        if index == 0:
            data += b" " * BLOCK_SIZE
        identity.extend(struct.pack("<I", len(data)))
        identity.extend(data)
        archive.put(path, data)
    with destination.open("xb") as stream:
        stream.write(archive.serialize())
    return digest(identity)


if __name__ == "__main__":
    print(create(Path(sys.argv[1]), Path(sys.argv[2])))
