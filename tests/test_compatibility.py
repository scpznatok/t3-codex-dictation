import json
import os
import shutil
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
    def test_indicator_pin_and_resource_selection(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            relative = Path("compatibility/indicator-0.1.1")
            folder = root / relative
            shutil.copytree(build.root / relative, folder)
            manifest = folder / "compatibility.json"
            targets = json.loads(manifest.read_bytes())["targets"]
            clean = next(row for row in targets if row["original"] == build.expected)
            other = next(row for row in targets if row != clean)
            resources = []
            with patch.object(build, "root", root):
                pairs = build.indicator_pairs(root, resources, other["original"])
                self.assertEqual(len(pairs), len(targets))
                self.assertEqual(
                    {item.rsplit(",", 1)[1] for item in resources},
                    {"indicator-" + row["resource"] for row in (clean, other)},
                )
                delta = folder / (other["resource"] + ".gz")
                delta.write_bytes(delta.read_bytes()[:-1])
                with self.assertRaisesRegex(ValueError, "delta mismatch"):
                    build.indicator_pairs(root, [], other["original"])
                manifest.write_bytes(manifest.read_bytes() + b" ")
                with self.assertRaisesRegex(ValueError, "Unexpected Indicator manifest"):
                    build.indicator_pairs(root, [], other["original"])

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
