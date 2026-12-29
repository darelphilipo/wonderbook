"""Lets the model of the runs look at the newest app pictures.

python3 picture-look.py <folder with pictures> <file for what it sees>

It gets the pictures of one phone and one tablet, and may only name things that
are broken. The first picture holds a random number: an answer without that
number means the pictures were not really seen, so all of it is thrown away.
What comes out is a guess, so the next run checks it before changing anything.
"""
import glob
import os
import random
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

MODEL = os.environ.get('LOOK_MODEL', 'opencode/deepseek-v4.1-flash-free')
GROUPS = ['phone-upright-buttons', 'tablet-sideways-buttons']
FINE = os.path.abspath('.autopilot/pictures-fine.txt')
MOST = 3

source, target = sys.argv[1:3]


def look(group):
    files = {os.path.basename(file)[:-4]: file for file in glob.glob(
        os.path.join(source, '**', f'{group}-*.png'), recursive=True)}
    if not files:
        return []
    folder = tempfile.mkdtemp(prefix='look-')
    code = str(random.randint(10000, 99999))
    card = Image.new('RGB', (700, 300), 'white')
    ImageDraw.Draw(card).text((120, 80), code, fill='black', font=ImageFont.load_default(140))
    card.save(os.path.join(folder, 'number.jpg'))
    for name, file in files.items():
        image = Image.open(file).convert('RGB')
        image.thumbnail((1280, 1280))
        image.save(os.path.join(folder, f'{name}.jpg'), quality=88)
    fine = open(FINE, encoding='utf8').read()[:3000] if os.path.exists(FINE) else 'nothing yet'
    prompt = (
        'Open number.jpg in this folder with the read tool, then every other .jpg, one by one. '
        'They are screens of an Android app with stories for kids of 6 to 12. '
        'Name only what is BROKEN and what you can point at: words cut off or on top of other words, words too pale to read, '
        'a button that covers another one, an empty box where a photo belongs, or a big part of the screen that is blank. '
        'Do not name style, colors, taste, ideas, or a list that goes on below the edge of the screen: that is how it scrolls. '
        'The bar with Android apps at the bottom and the clock at the top are not ours. An empty drawing page is right. '
        f'These were checked before and are fine: {fine} '
        'Most of the time nothing is broken, and then you name nothing. Do not write or change any file. '
        'End with these lines and nothing after them: NUMBER: <the number in number.jpg>, then at most '
        f'{MOST} lines like PROBLEM <file name without .jpg>: <what is broken and where, in one short sentence>.'
    )
    answer = subprocess.run(
        ['timeout', '--signal=INT', '--kill-after=20s', '4m', 'opencode', 'run', '--model', MODEL, prompt],
        cwd=folder, capture_output=True, text=True, errors='replace', stdin=subprocess.DEVNULL)
    text = re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', answer.stdout)
    print(f'--- {group}\n{text[-3000:]}\n{answer.stderr[-1000:]}')
    if not re.search(rf'NUMBER:\W*{code}\b', text):
        print(f'{group}: the pictures were not really seen, nothing is kept.')
        return []
    found = []
    for name, what in re.findall(r'^\W*PROBLEM\W+([a-z0-9-]+?)(?:\.jpg)?\W*:\W*(.+)$', text, re.M):
        line = f'{name}: DeepSeek sees: {re.sub(chr(0x2014), ",", what).strip()[:130]}'
        if name in files and line not in found:
            found.append(line)
    return found[:MOST]


seen = [line for group in GROUPS for line in look(group)]
os.makedirs(os.path.dirname(target), exist_ok=True)
if seen:
    with open(target, 'w', encoding='utf8') as out:
        out.write('\n'.join(seen) + '\n')
print('\n'.join(seen) or 'Nothing broken was seen.')
