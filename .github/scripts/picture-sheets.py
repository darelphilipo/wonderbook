"""Puts the app pictures side by side: one sheet per device, turn and buttons.

python3 picture-sheets.py <folder with pictures> <folder for sheets>
"""
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ORDER = ['explore', 'explore-end', 'shelf', 'story', 'quiz', 'trophies',
         'sounds', 'top10', 'notebook', 'parents']
source, target = sys.argv[1:3]
os.makedirs(target, exist_ok=True)
groups = {}
for file in glob.glob(os.path.join(source, '**', '*.png'), recursive=True):
    kind, way, nav, name = os.path.basename(file)[:-4].split('-', 3)
    groups.setdefault((kind, way, nav), {})[name] = file
for (kind, way, nav), files in sorted(groups.items()):
    names = sorted(files, key=lambda n: ORDER.index(n) if n in ORDER else 99)
    wide = way == 'sideways'
    columns, width = (2, 1100) if wide else (5, 480)
    images = []
    for name in names:
        image = Image.open(files[name]).convert('RGB')
        images.append(image.resize((width, round(image.height * width / image.width))))
    height = max(image.height for image in images)
    rows = -(-len(images) // columns)
    sheet = Image.new('RGB', (columns * (width + 20) + 20, rows * (height + 60) + 20), '#777777')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(28)
    for index, (name, image) in enumerate(zip(names, images)):
        x = 20 + index % columns * (width + 20)
        y = 20 + index // columns * (height + 60)
        draw.text((x, y), name, fill='white', font=font)
        sheet.paste(image, (x, y + 40))
    sheet.save(os.path.join(target, f'{kind}-{way}-{nav}.jpg'), quality=88)
print(f'{len(groups)} sheets made')
