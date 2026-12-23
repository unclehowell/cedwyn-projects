#!/usr/bin/env python3
"""Rewrite root-relative links so a static site works under /<repo>/ on GitHub Pages.

Usage: python3 tools/gh-pages-prefix.py <site-dir> /<repo>
"""
import pathlib
import re
import sys

ATTR = re.compile(r'(\b(?:href|src|action)=")(/(?!/))')
CSS_URL = re.compile(r'(url\(\s*["\']?)(/(?!/))')


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__.strip())
        return 2
    root = pathlib.Path(sys.argv[1])
    prefix = sys.argv[2].rstrip("/")
    if not root.is_dir():
        print(f"not a directory: {root}")
        return 2
    changed = 0
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        suffix = p.suffix.lower()
        if suffix in (".html", ".htm"):
            s = p.read_text(encoding="utf-8")
            t = ATTR.sub(lambda m: m.group(1) + prefix + "/", s)
        elif suffix == ".css":
            s = p.read_text(encoding="utf-8")
            t = CSS_URL.sub(lambda m: m.group(1) + prefix + "/", s)
        else:
            continue
        if t != s:
            p.write_text(t, encoding="utf-8")
            changed += 1
    print(f"gh-pages-prefix: rewrote {changed} files with prefix {prefix}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
