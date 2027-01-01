"""Puts the app pictures side by side: one sheet per device, turn and buttons.

python3 picture-sheets.py <folder with pictures> <folder for sheets>
"""
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ORDER = ['setup', 'setup-handoff', 'explore', 'explore-end', 'search', 'search-results',
         'shelf', 'shelf-end', 'solar-system', 'planet', 'story', 'story-middle', 'story-end',
         'story-photo', 'story-fact-card', 'quiz', 'quiz-answer', 'quiz-end', 'time-up',
         'new-badge', 'level-up', 'trophies', 'trophies-end', 'stamps', 'days-old',
         'days-old-answer', 'readers', 'sounds', 'sounds-end', 'sound-playing', 'guess',
         'top10', 'notebook', 'drawing', 'more-colors', 'more-colors-space',
         'color-picked', 'color-picked-big-text', 'clear-button', 'clear-drawing',
         'clear-drawing-big-text', 'cleared', 'stamp-picker', 'saved-drawing', 'my-saves',
         'fact-card', 'parents']
source, target = sys.argv[1:3]


def place(name):
    """The order on a sheet: as above, other screens after them, turned ones last."""
    turned = name.startswith('turned-')
    base = name.removeprefix('turned-')
    return turned, ORDER.index(base) if base in ORDER else len(ORDER), base


def clock_contrast(image, kind):
    """How well the clock and battery icons stand out, from 1 (not at all)."""
    top, bottom = (30, 105) if kind.endswith('phone') else (8, 40)
    strip = image.crop((0, top, image.width, bottom))
    def light(pixel):
        parts = [v / 255 for v in pixel[:3]]
        parts = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in parts]
        return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]
    raw = strip.tobytes()
    values = sorted(light(raw[i:i + 3]) for i in range(0, len(raw), 3))
    few = max(1, len(values) // 500)
    middle = values[len(values) // 2]
    return max((values[-few] + 0.05) / (middle + 0.05), (middle + 0.05) / (values[few] + 0.05))


hard_to_see = []
os.makedirs(target, exist_ok=True)
groups = {}
for file in glob.glob(os.path.join(source, '**', '*.png'), recursive=True):
    kind, way, nav, name = os.path.basename(file)[:-4].split('-', 3)
    groups.setdefault((kind, way, nav), {})[name] = file
for (kind, way, nav), files in sorted(groups.items()):
    names = sorted(files, key=place)
    wide = way == 'sideways'
    columns, width = (2 if len(files) < 13 else 3, 1100) if wide else (5 if len(files) < 13 else 7, 480)
    images = []
    for name in names:
        image = Image.open(files[name]).convert('RGB')
        contrast = clock_contrast(image, kind)
        if contrast < 3:
            hard_to_see.append(f'{kind}-{way}-{nav}-{name}: the clock icons are hard to see ({contrast:.1f} to 1)')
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
if hard_to_see:
    with open(os.path.join(source, 'look-at-clock.txt'), 'w') as out:
        out.write('\n'.join(hard_to_see) + '\n')
print(f'{len(groups)} sheets made, {len(hard_to_see)} with clock icons that are hard to see')
