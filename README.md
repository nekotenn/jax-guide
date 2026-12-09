# ジャックスガイド

弟向けの、スマホで見るジャックス（LoL）ガイド。ホーム画面に追加して使う Web アプリ（PWA）。
ビルドは不要で、HTML / CSS / JS と JSON だけでできている。

## 画面

- **相手**：トップ／ジャングル切替、ひらがなでも引ける検索、よく当たる相手、よく来る相手の一覧
- **対面カード**：難しさ、避けるスキル、戦うチャンス、Lv1〜3、Lv6以降、ルーン、最初の買い物、スキル順、ビルド
- **試合中**：状況ボタンを押すと、考えることの候補が出る
- **ジャックス**：スキルと CD（Riot 公式データ）

## データ

| ファイル | 中身 | 更新方法 |
| --- | --- | --- |
| `data/riot.json` | チャンピオン一覧、ジャックスのスキル | `python tools/build_data.py`（パッチごと） |
| `data/guide.json` | 状況ボタン、よく来る相手、タイプ別の目安 | 手で編集 |
| `data/matchups.json` | 対面ごとの対策 | 手で編集 |

`data/matchups.json` の書き方（キーは Riot のチャンピオン ID。空の項目は「まだ」と薄く出る。difficulty は 1〜10 で、楽・ふつう・きつい・かなりきつい の色になる）:

```json
{
  "top": {
    "Darius": {
      "difficulty": 0,
      "avoid": "（形の例。中身は書き方を示すだけ）",
      "windows": "…",
      "early": "…",
      "lv6": "…",
      "runes": "…",
      "start": "…",
      "skills": "…",
      "build": "…",
      "notes": "…",
      "video": "https://youtu.be/...?t=123"
    }
  },
  "jungle": {}
}
```

## 手元で確認

```
python -m http.server 8765
```
を実行して http://localhost:8765 を開く。
