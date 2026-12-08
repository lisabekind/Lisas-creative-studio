# Renders the cover-emoji set from Noto Color Emoji (Apache 2.0 / OFL) into assets/emoji/<name>.png.
# Run once: python3 scripts/render-emoji.py
import json, os
from PIL import Image, ImageDraw, ImageFont
EMOJI = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'src', 'media', 'emoji.json')))
font = ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf', 109, layout_engine=ImageFont.Layout.BASIC)
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'emoji')
for name, ch in EMOJI.items():
    im = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((80, 80), ch, font=font, embedded_color=True, anchor='mm')
    im = im.crop(im.getbbox())
    im.save(os.path.join(out, f'{name}.png'))
print(len(EMOJI), 'emoji')
