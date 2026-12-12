#!/usr/bin/env python3
"""Commit and push repository changes at a Trellis lifecycle boundary."""

from __future__ import annotations

import subprocess
import sys


def run(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, text=True, capture_output=True, check=False)


def main() -> int:
    event = sys.argv[1] if len(sys.argv) > 1 else "lifecycle"
    status = run("git", "status", "--porcelain")
    if status.returncode != 0:
        print(status.stderr.strip(), file=sys.stderr)
        return status.returncode
    if not status.stdout.strip():
        print(f"[auto-git-sync] clean after {event}")
        return 0

    add = run("git", "add", "-A")
    if add.returncode != 0:
        print(add.stderr.strip(), file=sys.stderr)
        return add.returncode

    commit = run("git", "commit", "-m", f"chore: auto-sync changes ({event})")
    if commit.returncode != 0:
        print(commit.stdout.strip(), file=sys.stderr)
        print(commit.stderr.strip(), file=sys.stderr)
        return commit.returncode

    branch = run("git", "branch", "--show-current")
    if branch.returncode != 0 or not branch.stdout.strip():
        print("Unable to determine current Git branch", file=sys.stderr)
        return 1

    push = run("git", "push", "origin", "HEAD")
    if push.returncode != 0:
        print(push.stdout.strip(), file=sys.stderr)
        print(push.stderr.strip(), file=sys.stderr)
        return push.returncode

    print(f"[auto-git-sync] committed and pushed {branch.stdout.strip()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
