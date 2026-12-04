#!/usr/bin/env python3
"""Klee One のサブセットTTFを作る。

@fontsource/klee-one の woff ファイル(Unicode範囲ごとに分割されている)から、
必要な文字を含むものだけをサブセット化し、1つのTTFにまとめる。

使い方: python3 scripts/build-font.py [出力パス] [太さ(400|600)]
必要な文字は src/data/sets.ts と見出し用の文字から集める。
"""
import glob
import io
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules/@fontsource/klee-one/files"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public/fonts/KleeOne-Regular-subset.ttf"
WEIGHT = sys.argv[2] if len(sys.argv) > 2 else "400"

sets_ts = (ROOT / "src/data/sets.ts").read_text(encoding="utf-8")
strings = re.findall(r"'([^']*)'", sets_ts)
# 見出し用の字と、日記の採点で使う ひらがな・カタカナ全部と記号
extra = "0123456789①②③④⑤⑥⑦⑧⑨⑩ 年漢字"
extra += "".join(chr(c) for c in range(0x3041, 0x3097))  # ぁ〜ゖ
extra += "".join(chr(c) for c in range(0x30A1, 0x30FB)) + "ー"  # ァ〜ヺ、ー
extra += "、。「」!?！？"
needed = sorted({c for s in strings for c in s} | set(extra))
needed_cp = {ord(c) for c in needed}

pieces = []
covered = set()
for path in sorted(glob.glob(str(SRC / f"klee-one-*-{WEIGHT}-normal.woff"))):
    font = TTFont(path)
    cps = set(font.getBestCmap().keys()) & needed_cp
    if not cps:
        continue
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.flavor = None
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted(cps))
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = None
    font.save(buf)
    buf.seek(0)
    pieces.append(buf)
    covered |= cps

missing = [chr(c) for c in needed_cp - covered if not chr(c).isspace()]
if missing:
    print("missing glyphs:", "".join(missing), file=sys.stderr)
    sys.exit(1)

tmp = []
for i, b in enumerate(pieces):
    p = OUT.parent / f".piece{i}.ttf"
    p.write_bytes(b.getvalue())
    tmp.append(str(p))
merged = Merger().merge(tmp)
for p in tmp:
    Path(p).unlink()
merged["name"].setName("Klee One" if WEIGHT == "400" else f"Klee One {WEIGHT}", 1, 3, 1, 0x409)
OUT.parent.mkdir(parents=True, exist_ok=True)
merged.save(str(OUT))
check = set(TTFont(str(OUT)).getBestCmap().keys())
still = [chr(c) for c in needed_cp - check if not chr(c).isspace()]
if still:
    print("missing after merge:", "".join(still), file=sys.stderr)
    sys.exit(1)
print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {len(needed)} chars, {len(pieces)} pieces)")
