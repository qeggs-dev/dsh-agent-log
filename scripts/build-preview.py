#!/usr/bin/env python3
"""Bundle the daily log into one file:// preview: index + all day JSON + CSS/JS."""

from __future__ import annotations

import base64
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def data_uri(path: pathlib.Path, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def collect_fs() -> dict[str, str]:
    files = {"index.json": (ROOT / "index.json").read_text(encoding="utf-8")}
    for path in sorted((ROOT / "data").glob("*.json")):
        files["data/" + path.name] = path.read_text(encoding="utf-8")
    return files


def build() -> pathlib.Path:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "assets" / "style.css").read_text(encoding="utf-8")
    js = (ROOT / "assets" / "app.js").read_text(encoding="utf-8")
    files = collect_fs()
    payload = json.dumps(files, ensure_ascii=False).replace("<", "\\u003c")

    html = html.replace('<link rel="stylesheet" href="assets/style.css">', f"<style>\n{css}\n</style>")
    html = html.replace(
        '<script type="module" src="assets/app.js"></script>',
        f"<script>window.__LOG_FS__ = {payload};</script>\n<script type=\"module\">\n{js}\n</script>",
    )
    favicon = data_uri(ROOT / "assets" / "favicon.svg", "image/svg+xml")
    html = html.replace('href="assets/favicon.svg"', f'href="{favicon}"')

    out = ROOT / "preview.html"
    out.write_text(html, encoding="utf-8")
    return out


def self_test() -> None:
    html = build().read_text(encoding="utf-8")
    assert 'href="assets/' not in html, "CSS/favicon not inlined"
    assert 'src="assets/' not in html, "JS not inlined"
    assert "window.__LOG_FS__" in html, "data not inlined"
    assert "renderBody" in html, "app bundle missing"
    assert "个人 DSH 使用记录" in html, "title missing"
    print("preview self-test ok")


if __name__ == "__main__":
    if "--self-test" in sys.argv[1:]:
        self_test()
    else:
        target = build()
        print(f"wrote {target} ({target.stat().st_size} bytes)")
