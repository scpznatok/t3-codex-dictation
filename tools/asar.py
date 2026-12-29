import json
import os
import struct
from hashlib import sha256
from pathlib import Path

root = Path(__file__).resolve().parents[1]
t3_dir = Path(os.environ.get("T3_CODE_DIR", root / "vendor/t3code")).resolve()
archive = t3_dir / "resources/server.asar"
expected = "3697f07bf1ca9a472b25a7cb06ad0aece6e52272be7f0273555dcb5a0b5fd3ef"
BLOCK_SIZE = 4 * 1024 * 1024


def digest(content: bytes) -> str:
    return sha256(content).hexdigest()


class Archive:
    def __init__(self, source: bytes, expected_hash: str = expected):
        if digest(source) != expected_hash:
            raise ValueError("Unsupported T3 Code build")
        _, header_size, _, json_size = struct.unpack_from("<IIII", source)
        self.tree = json.loads(source[16 : 16 + json_size])
        self.payload = bytearray(source[8 + header_size :])

    def names(self, directory):
        node = self.tree
        for name in directory.strip("/").split("/"):
            node = node["files"][name]
        return node["files"].keys()

    def read(self, path: str) -> bytes:
        node = self.tree
        for name in path.split("/"):
            node = node["files"][name]
        offset = int(node["offset"])
        return bytes(self.payload[offset : offset + node["size"]])

    def put(self, path: str, content: bytes) -> None:
        node = self.tree
        for name in path.split("/"):
            node = node.setdefault("files", {}).setdefault(name, {})
        blocks = [
            digest(content[i : i + BLOCK_SIZE])
            for i in range(0, len(content), BLOCK_SIZE)
        ]
        node.update(
            size=len(content),
            offset=str(len(self.payload)),
            integrity={
                "algorithm": "SHA256",
                "hash": digest(content),
                "blockSize": BLOCK_SIZE,
                "blocks": blocks,
            },
        )
        self.payload.extend(content)

    def serialize(self) -> bytes:
        header = json.dumps(
            self.tree, separators=(",", ":"), ensure_ascii=False
        ).encode()
        aligned = (len(header) + 3) // 4 * 4
        prefix = struct.pack("<IIII", 4, aligned + 8, aligned + 4, len(header))
        return prefix + header.ljust(aligned, b"\0") + self.payload
