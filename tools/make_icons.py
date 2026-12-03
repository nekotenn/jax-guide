"""ホーム画面用のアイコン（192px / 512px）を作る。"""
import pathlib
from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path(__file__).resolve().parent.parent / "icons"
OUT.mkdir(exist_ok=True)

for size in (192, 512):
    img = Image.new("RGB", (size, size), "#12151c")
    d = ImageDraw.Draw(img)
    pad = size * 0.14  # マスク時に切れないよう余白を取る
    d.ellipse([pad, pad, size - pad, size - pad], fill="#e2b04a")
    font = ImageFont.load_default(size=int(size * 0.46))
    d.text((size / 2, size / 2), "J", font=font, fill="#12151c", anchor="mm")
    img.save(OUT / f"icon-{size}.png")
print("ok")
