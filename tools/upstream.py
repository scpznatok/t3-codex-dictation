"""Discover the latest stable T3 Code release without executing downloaded code."""

import json
import os
import re
from pathlib import Path
from urllib.request import Request, urlopen

UPSTREAM = "pingdotgg/t3code"
BASELINE = (0, 1, 18)


def candidate(release):
    match = re.fullmatch(r"v([0-9]+\.[0-9]+\.[0-9]+)", release["tag_name"])
    if not match or release["draft"] or release["prerelease"]:
        raise ValueError("Expected a stable release")
    version = match[1]
    if tuple(map(int, version.split("."))) <= BASELINE:
        return None
    name = f"T3-Code-{version}-x64.exe"
    assets = [a for a in release["assets"] if a["name"] == name]
    digest = assets[0].get("digest") if len(assets) == 1 else None
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest or ""):
        return version, "unavailable"
    return version, digest[7:]


def get(endpoint):
    request = Request(
        "https://api.github.com/repos/" + endpoint,
        headers={"Authorization": "Bearer " + os.environ["GH_TOKEN"]},
    )
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def pages(endpoint):
    page = 1
    while True:
        batch = get(
            endpoint + ("&" if "?" in endpoint else "?") + f"per_page=100&page={page}"
        )
        yield from batch
        if len(batch) < 100:
            return
        page += 1


def main():
    result = candidate(get(UPSTREAM + "/releases/latest"))
    if result is None:
        print("The latest stable version is covered by the pinned build")
        return
    version, digest = result
    repo = os.environ["GITHUB_REPOSITORY"]
    tag = "compat-t3-" + version
    title = "Check compatibility with T3 Code " + version
    if any(r["tag_name"] == tag for r in pages(repo + "/releases")):
        print("Already drafted or released", tag)
        return
    issue = next(
        (
            i
            for i in pages(repo + "/issues?state=all")
            if "pull_request" not in i
            and i["title"] == title
            and i["user"]["login"] == "github-actions[bot]"
        ),
        None,
    )
    if issue and os.environ["GITHUB_EVENT_NAME"] == "schedule":
        print("Already reported", issue["html_url"])
        return
    with Path(os.environ["GITHUB_OUTPUT"]).open("a") as out:
        print("version=" + version, file=out)
        print("digest=" + digest, file=out)
        if issue:
            print("issue=" + str(issue["number"]), file=out)


if __name__ == "__main__":
    main()
