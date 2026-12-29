from asar import Archive, archive
from patches import changes


def build(*, offline: bool) -> bytes:
    target = Archive(archive.read_bytes())
    for path, content in changes(target.read, offline=offline):
        target.put(path, content)
    return target.serialize()
