#!/usr/bin/env python3
"""App Store に入れる文と画像を、docs から並べる。使い方: store-texts.py app-store X.Y.Z <出す先(無いか、空のフォルダ)>

<出す先>/plan.json と <出す先>/images/<言語>/ を作る。入れるのは store_prepare.rb (#298。手順は docs/store-release.md)。
文の元は docs/app-store/ だけ(ここに写しを持たない)。欄が 1 つずつ無い・長すぎる・画像の枚数が違う時は、何も作らずに止まる。
JSON の欄の名前は Spaceship と同じ。書かない欄は変えない。外へ通信しない。Python の標準の部品だけで動く。
"""
import json
import re
import shutil
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / "docs/app-store"
LISTING, CONSOLE = "listing.md", "console-input.md"

# App Store の言語: (listing.md の言語の名前, 画像のフォルダの名前)
LANGS = {"ja": ("日本語", "ja"), "en-US": ("英語", "en")}
# 画像のフォルダと枚数(App Store が小さい画面の分も作るので、iphone/ は入れない)
SHOTS = {"iphone-69": 7, "ipad-13": 8}

# 字数の上限。キーワードと審査のメモはバイト
LIMITS = {"name": 30, "subtitle": 30, "promotional_text": 170, "description": 4000}
BYTE_LIMITS = {"keywords": 100, "notes": 4000}


class Stop(Exception):
    pass


def one(where, label, pattern, text):
    found = re.findall(pattern, text, flags=re.M | re.S)
    if len(found) != 1:
        raise Stop(f"{where}: 「{label}」が {len(found)} 個ある(1 個のはず)")
    return found[0]


def row(text, label):
    """短い項目の表の 1 行「| <名前> (<上限>) | <日本語> | <英語> |」"""
    return dict(zip(LANGS, one(LISTING, label, rf"^\| {re.escape(label)} \([^)|\n]*\) \| ([^|\n]*) \| ([^|\n]*) \|$", text)))


def urls(text, label):
    """基本情報の表の 1 行「| <名前> | <日本語> (英語は <英語>) |」"""
    return dict(zip(LANGS, one(LISTING, label, rf"^\| {re.escape(label)} \| (\S+) \(英語は ([^\s)]+)\) \|$", text)))


def block(where, text, title):
    """見出しのすぐ後の ```text の囲みの中"""
    return one(where, title, rf"^### {re.escape(title)}\n\n```text\n(.*?)\n```$", text)


def check(where, fields):
    for key, value in fields.items():
        if not value.strip():
            raise Stop(f"{where}の {key} が空")
        if len(value) > LIMITS.get(key, len(value)):
            raise Stop(f"{where}の {key} が長い: {len(value)} 字(上限 {LIMITS[key]})")
        size = len(value.encode())
        if size > BYTE_LIMITS.get(key, size):
            raise Stop(f"{where}の {key} が長い: {size} バイト(上限 {BYTE_LIMITS[key]})")
        if key.endswith("_url") and not re.fullmatch(r"https://app\.forza7\.jp/redocean/\S*", value):
            raise Stop(f"{where}の {key} の番地の形が違う")


def shots(folder):
    """端末ごとに同じ名前の画像があるので、端末の名前を頭に付けて重ならないようにする"""
    found = []
    for device, count in SHOTS.items():
        files = sorted((DOCS / "screenshots" / device / folder).glob("*.png"))
        if len(files) != count:
            raise Stop(f"{device}/{folder} の画像が {len(files)} 枚ある({count} 枚のはず)")
        found += [(file, f"{device}-{file.name}") for file in files]
    return found


def app_store(version):
    listing = (DOCS / LISTING).read_text(encoding="utf-8")
    console = (DOCS / CONSOLE).read_text(encoding="utf-8")
    names, subtitles, promotions, keywords = (row(listing, k) for k in ("名前", "サブタイトル", "プロモーション用テキスト", "キーワード"))
    support, privacy = urls(listing, "サポート URL"), urls(listing, "プライバシーポリシー URL")
    notes = block(CONSOLE, console, "メモ (英語)")
    check("審査", {"notes": notes})

    version_texts, info_texts, images = {}, {}, {}
    for locale, (name, folder) in LANGS.items():
        # 「このバージョンの新機能」は、最初の版では入れられない。2 つ目の版から whats_new を足す
        version_texts[locale] = {
            "description": block(LISTING, listing, name),
            "promotional_text": promotions[locale],
            "keywords": keywords[locale],
            "support_url": support[locale],
        }
        info_texts[locale] = {"name": names[locale], "subtitle": subtitles[locale], "privacy_policy_url": privacy[locale]}
        check(name, {**version_texts[locale], **info_texts[locale]})
        images[locale] = shots(folder)

    plan = {
        "app_id": "jp.forza7.app.redocean",
        "version": version,
        "version_texts": version_texts,
        "info_texts": info_texts,
        # 名前とパスワードは、持ち主が App Store Connect に直接入れる
        "review": {"notes": notes, "demo_account_required": True},
        "screenshots": {locale: [f"images/{locale}/{name}" for _, name in files] for locale, files in images.items()},
    }
    return plan, images


def main():
    if len(sys.argv) != 4 or sys.argv[1] != "app-store" or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", sys.argv[2]):
        raise Stop("使い方: store-texts.py app-store X.Y.Z <出す先>")
    out = Path(sys.argv[3])
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise Stop("出す先が空でない")
    plan, images = app_store(sys.argv[2])
    for locale, files in images.items():
        folder = out / "images" / locale
        folder.mkdir(parents=True)
        for file, name in files:
            shutil.copyfile(file, folder / name)
    (out / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    try:
        main()
    except Stop as stop:
        sys.exit(f"store-texts: {stop}")
