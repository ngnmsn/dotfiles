#!/usr/bin/env python3
"""Ghostty のテーマの色から、文字の読みやすさ (WCAG のコントラスト比) を計算する。

使い方: python3 -I contrast.py ["テーマ名" ...]   (引数なし: 今のテーマ)

4.5 以上が読みやすさの目安。3 未満は「!!」、4.5 未満は「!」を付けて表示する。
プロンプトの組み合わせは references/prompt.md の「配色」と合わせてある。
"""

import os
import re
import subprocess
import sys

THEME_DIRS = [
    os.path.expanduser("~/.config/ghostty/themes"),
    "/Applications/Ghostty.app/Contents/Resources/ghostty/themes",
]

NAMES = {0: "black", 1: "red", 2: "green", 3: "yellow", 4: "blue", 5: "purple",
         6: "cyan", 7: "white", 8: "bright-black", 15: "bright-white"}

# (説明, 背景, 文字)  背景/文字は 0〜15 の番号か "bg" / "fg"
PAIRS = [
    ("ふつうの文字", "bg", "fg"),
    ("プロンプト: ディレクトリ", 4, 0),
    ("プロンプト: git のブランチ", 8, 5),
    ("プロンプト: git の状態", 8, 3),
    ("プロンプト: git の rebase 中など", 8, 1),
    ("プロンプト: 言語のバージョン", 2, 0),
    ("プロンプト: user@host", 3, 0),
    ("statusline の補助の文字", "bg", 7),
    ("8番を文字に使った場合", "bg", 8),
]


def current_theme():
    try:
        out = subprocess.run(["ghostty", "+show-config"], capture_output=True, text=True).stdout
    except FileNotFoundError:
        return "TokyoNight"
    m = re.search(r"^theme = (.+)$", out, re.M)
    if not m:
        return "TokyoNight"
    t = m.group(1).strip()
    if "dark:" in t:
        t = t.split("dark:", 1)[1].split(",", 1)[0].strip()
    return t


def load(name):
    for d in THEME_DIRS:
        path = os.path.join(d, name)
        if os.path.isfile(path):
            break
    else:
        return None
    colors = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            m = re.match(r"\s*palette\s*=\s*(\d+)\s*=\s*(#[0-9a-fA-F]{6})", line)
            if m:
                colors[int(m.group(1))] = m.group(2).lower()
            m = re.match(r"\s*(background|foreground)\s*=\s*(#[0-9a-fA-F]{6})", line)
            if m:
                colors[{"background": "bg", "foreground": "fg"}[m.group(1)]] = m.group(2).lower()
    return colors


def luminance(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    rgb = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def ratio(a, b):
    hi, lo = sorted([luminance(a), luminance(b)], reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def mark(r):
    return "!!" if r < 3 else "! " if r < 4.5 else "  "


def label(key):
    if key in ("bg", "fg"):
        return {"bg": "background", "fg": "foreground"}[key]
    return f"{key}:{NAMES.get(key, '')}"


def report(name):
    c = load(name)
    if c is None:
        print(f"\n{name}: テーマが見つからない (ghostty +list-themes で名前を確認)")
        return
    print(f"\n== {name}   背景 {c.get('bg')}  文字色 {c.get('fg')}")
    print("  16色と背景のコントラスト比:")
    for i in range(16):
        if i in c:
            r = ratio(c[i], c["bg"])
            print(f"    {i:>2} {NAMES.get(i, ''):<12} {c[i]}  {r:5.2f} {mark(r)}")
    print("  使っている組み合わせ (背景 / 文字):")
    for desc, bg, fg in PAIRS:
        if bg not in c or fg not in c:
            continue
        r = ratio(c[bg], c[fg])
        pair = f"{label(bg)} / {label(fg)}"
        print(f"    {mark(r)} {r:5.2f}  {pair:<32} {desc}")


def main():
    names = sys.argv[1:] or [current_theme()]
    for n in names:
        report(n)
    print()


if __name__ == "__main__":
    main()
