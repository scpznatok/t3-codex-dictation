import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import upstream
import build
from patches import locate, replace_once


class CompatibilityTests(unittest.TestCase):
    def test_overlay_templates(self):
        tree = {"files": {}}
        self.assertEqual((len(build.VOICE), len(build.INDICATOR)), (8, 3))
        self.assertEqual(len(set(build.VOICE + build.INDICATOR)), 11)
        for path in build.VOICE + build.INDICATOR:
            node = tree
            for part in path.split("/")[:-1]:
                node = node["files"].setdefault(part, {"files": {}})
        for mask in range(4):
            template = build.template(tree, mask)
            for index in range(11):
                self.assertEqual(template.count(f'"@slot{index}@"'.encode()),
                                 int(bool(mask & (1 if index < 8 else 2))))
        self.assertNotIn("@slot", json.dumps(tree))

    def test_overlay_rejects_wrong_ownership(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(build, "Archive"):
            source = Path(tmp) / "clean"
            source.write_bytes(b"test")
            for paths in [build.VOICE[:-1], build.VOICE[::-1], build.VOICE + build.INDICATOR]:
                with patch.object(build, "changes", return_value=[(p, b"x") for p in paths]):
                    with self.assertRaisesRegex(ValueError, "ownership"):
                        build.write_overlay(Path(tmp), source)

    def setUp(self):
        self.release = {
            "tag_name": "v0.1.19",
            "draft": False,
            "prerelease": False,
            "assets": [
                {"name": "T3-Code-0.1.19-x64.exe", "digest": "sha256:" + "a" * 64}
            ],
        }

    def test_release_identity(self):
        self.assertEqual(upstream.candidate(self.release), ("0.1.19", "a" * 64))
        self.release["assets"] = []
        self.assertEqual(upstream.candidate(self.release), ("0.1.19", "unavailable"))
        self.release["tag_name"] = "v0.1.18"
        self.assertIsNone(upstream.candidate(self.release))
        self.release["tag_name"] = "v0.1.19\nextra=value"
        with self.assertRaises(ValueError):
            upstream.candidate(self.release)

    def test_deduplicate(self):
        issue = {
            "number": 3,
            "title": "Check compatibility with T3 Code 0.1.19",
            "user": {"login": "github-actions[bot]"},
            "html_url": "test",
        }
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "output"
            env = {
                "GITHUB_OUTPUT": str(output),
                "GITHUB_EVENT_NAME": "schedule",
                "GITHUB_REPOSITORY": "example/test",
            }
            with (
                patch.dict(os.environ, env),
                patch.object(upstream, "get", return_value=self.release),
                patch.object(upstream, "pages") as pages,
            ):
                pages.side_effect = [
                    [{"tag_name": "compat-t3-0.1.19"}],
                    [],
                    [issue],
                    [],
                    [issue],
                ]
                upstream.main()
                upstream.main()
                self.assertFalse(output.exists())
                os.environ["GITHUB_EVENT_NAME"] = "workflow_dispatch"
                upstream.main()
                self.assertIn("issue=3", output.read_text())

    def test_hashed_bundle_names(self):
        files = {"settings-new.mjs": b"marker", "settings-other.mjs": b"other"}
        archive = unittest.mock.Mock()
        archive.names.return_value = files.keys()
        archive.read.side_effect = files.__getitem__

        def lookup():
            return locate(archive, "", "settings-", ".mjs", b"marker")

        self.assertEqual(lookup(), "settings-new.mjs")
        files["settings-other.mjs"] = b"marker"
        with self.assertRaises(ValueError):
            lookup()
        for text in ["", "duplicated duplicated"]:
            with self.assertRaises(ValueError):
                replace_once(text, "duplicated", "changed")
