from asar import Archive, archive, expected
from patches import changes


def build(*, offline: bool, source=archive, checksum=expected) -> bytes:
    target = Archive(source.read_bytes(), checksum)
    for path, content in changes(target, offline=offline):
        target.put(path, content)
    return target.serialize()
