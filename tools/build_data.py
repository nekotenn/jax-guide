"""Riot Data Dragon から、アプリが使うデータを取り込む。

パッチが変わったら `python tools/build_data.py` を実行し直すだけで更新される。
"""
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DD = "https://ddragon.leagueoflegends.com"


def get(url):
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


# ビルド画面に出すアイテム・ルーン・サモナースペル（英語名で書く。日本語名と画像はここで引く）
ITEMS = [
    "Trinity Force", "Sheen", "Doran's Shield", "Doran's Blade", "Refillable Potion",
    "Ruby Crystal", "Long Sword", "Dagger", "Glowing Mote", "Plated Steelcaps",
    "Mercury's Treads", "Ionian Boots of Lucidity", "Boots of Swiftness", "Negatron Cloak",
    "Sundered Sky", "Spear of Shojin", "Titanic Hydra", "Hullbreaker", "Riftmaker",
    "Zhonya's Hourglass", "Sterak's Gage", "Frozen Heart", "Kaenic Rookern", "Wit's End",
    "Unending Despair",
]
RUNES = [
    "Grasp of the Undying", "Demolish", "Second Wind", "Overgrowth", "Biscuit Delivery",
    "Cosmic Insight", "Lethal Tempo", "Presence of Mind", "Legend: Alacrity",
    "Coup de Grace", "Last Stand", "Jack Of All Trades",
]
SUMMONERS = {"Flash": "SummonerFlash", "Teleport": "SummonerTeleport", "Ignite": "SummonerDot"}


def icons(version):
    """英語名 → {日本語名, 画像パス（/cdn/ からの相対）}"""
    out = {}
    en = get(f"{DD}/cdn/{version}/data/en_US/item.json")["data"]
    ja = get(f"{DD}/cdn/{version}/data/ja_JP/item.json")["data"]
    for name in ITEMS:
        ids = [k for k, v in en.items()
               if v["name"] == name and v.get("maps", {}).get("11") and v["gold"]["purchasable"]]
        i = min(ids, key=int)  # 同名が複数あるとき（例: フローズンハートの別版）は通常版
        out[name] = {"name": ja[i]["name"], "img": f"{version}/img/item/{i}.png"}

    ren = get(f"{DD}/cdn/{version}/data/en_US/runesReforged.json")
    rja = get(f"{DD}/cdn/{version}/data/ja_JP/runesReforged.json")
    for te, tj in zip(ren, rja):
        for se, sj in zip(te["slots"], tj["slots"]):
            for re_, rj in zip(se["runes"], sj["runes"]):
                if re_["name"] in RUNES:
                    out[re_["name"]] = {"name": rj["name"], "img": f"img/{re_['icon']}"}

    sja = get(f"{DD}/cdn/{version}/data/ja_JP/summoner.json")["data"]
    for name, key in SUMMONERS.items():
        out[name] = {"name": sja[key]["name"], "img": f"{version}/img/spell/{key}.png"}

    missing = [n for n in ITEMS + RUNES + list(SUMMONERS) if n not in out]
    if missing:
        raise SystemExit(f"見つからない: {missing}")
    return out


def main():
    version = get(f"{DD}/api/versions.json")[0]
    ja = get(f"{DD}/cdn/{version}/data/ja_JP/champion.json")["data"]
    en = get(f"{DD}/cdn/{version}/data/en_US/champion.json")["data"]

    champs = []
    for cid, c in ja.items():
        champs.append({
            "id": cid,                 # 例: "Darius"（画像のファイル名にも使う）
            "name": c["name"],         # 例: "ダリウス"
            "en": en[cid]["name"],     # 例: "Darius"
            "tags": c["tags"],         # 例: ["Fighter", "Tank"]
        })
    champs.sort(key=lambda c: c["name"])

    jax = get(f"{DD}/cdn/{version}/data/ja_JP/champion/Jax.json")["data"]["Jax"]
    spells = [{
        "key": "P",
        "name": jax["passive"]["name"],
        "text": jax["passive"]["description"],
        "image": f"passive/{jax['passive']['image']['full']}",
    }]
    for key, s in zip("QWER", jax["spells"]):
        spells.append({
            "key": key,
            "name": s["name"],
            "text": s["description"],
            "cooldown": s["cooldownBurn"],
            "cost": s["costBurn"],
            "range": s["rangeBurn"],
            "image": f"spell/{s['image']['full']}",
        })

    out = {"version": version, "champions": champs, "jax": {"spells": spells},
           "icons": icons(version)}
    DATA.mkdir(exist_ok=True)
    (DATA / "riot.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"patch {version}: {len(champs)} champions")


if __name__ == "__main__":
    main()
