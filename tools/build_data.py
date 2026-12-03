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

    out = {"version": version, "champions": champs, "jax": {"spells": spells}}
    DATA.mkdir(exist_ok=True)
    (DATA / "riot.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"patch {version}: {len(champs)} champions")


if __name__ == "__main__":
    main()
