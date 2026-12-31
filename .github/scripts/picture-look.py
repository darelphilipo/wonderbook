"""Lets the model of the runs look at the newest app pictures.

python3 picture-look.py <folder with pictures> <file for what it sees> [thorough]

It gets the main screens of one phone and one tablet. With `thorough` it gets every
screen of every device and turn: the picture with the Android buttons and the one
with swipes go side by side in one, a few screens at a time. It may only name things that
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
import threading
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageDraw, ImageFont

MODEL = os.environ.get('LOOK_MODEL', 'opencode/deepseek-v4.1-flash-free')
GROUPS = ['phone-upright-buttons', 'tablet-sideways-buttons']
AT_ONCE = 8
FINE = os.path.abspath('.autopilot/pictures-fine.txt')
MOST = 3
LIMIT = re.compile(r'usage limit|rate.?limit', re.I)
stopped = threading.Event()

source, target = sys.argv[1:3]
thorough = sys.argv[3:4] == ['thorough']


def pictures(start):
    return {os.path.basename(file)[:-4]: Image.open(file) for file in sorted(glob.glob(
        os.path.join(source, '**', f'{start}*.png'), recursive=True))}


def pair(one, two):
    """One picture with both, beside or above each other."""
    one, two = one.convert('RGB'), two.convert('RGB')
    wide = one.width > one.height
    size = (one.width, one.height * 2 + 40) if wide else (one.width * 2 + 40, one.height)
    both = Image.new('RGB', size, '#ff00ff')
    both.paste(one, (0, 0))
    both.paste(two, (0, one.height + 40) if wide else (one.width + 40, 0))
    return both


def sets():
    """What the model gets in one go: a name, and the pictures by their name."""
    if not thorough:
        return [(group, found) for group in GROUPS if (found := pictures(f'{group}-'))]
    every, all_sets = pictures(''), []
    ways = {}
    for name, image in every.items():
        kind, way, nav, screen = name.split('-', 3)
        ways.setdefault(f'{kind}-{way}', {}).setdefault(screen, {})[nav] = image
    for way, screens in sorted(ways.items()):
        made = [(f'{way}-both-{screen}', navs) for screen, navs in screens.items()]
        for start in range(0, len(made), AT_ONCE):
            all_sets.append((f'{way} part {start // AT_ONCE + 1}', dict(made[start:start + AT_ONCE])))
    return all_sets


def look(job):
    group, files = job
    if stopped.is_set():
        return None
    folder = tempfile.mkdtemp(prefix='look-')
    code = str(random.randint(10000, 99999))
    card = Image.new('RGB', (700, 300), 'white')
    ImageDraw.Draw(card).text((120, 80), code, fill='black', font=ImageFont.load_default(140))
    card.save(os.path.join(folder, 'number.jpg'))
    for name, file in files.items():
        if isinstance(file, dict):
            image = pair(*file.values()) if len(file) == 2 else next(iter(file.values())).convert('RGB')
        else:
            image = file.convert('RGB')
        image.thumbnail((1600, 1600) if thorough else (1280, 1280))
        image.save(os.path.join(folder, f'{name}.jpg'), quality=88)
    fine = open(FINE, encoding='utf8').read()[:3000] if os.path.exists(FINE) else 'nothing yet'
    prompt = (
        'Open number.jpg in this folder with the read tool, then every other .jpg, one by one. '
        'They are screens of an Android app with stories for kids of 6 to 12. '
        'Name only what is BROKEN and what you can point at: words cut off or on top of other words, words too pale to read, '
        'a button that covers another one, an empty box where a photo belongs, or a big part of the screen that is blank. '
        + ('Each picture shows one screen twice with a pink line between: with the three Android buttons and with swipes. '
           'Name it too when only one of the two is broken. '
           'A name with turned- is a screen just after the tablet was turned: look there for things in the wrong place or size. '
           if thorough else '') +
        'Do not name style, colors, taste, ideas, or a list that goes on below the edge of the screen: that is how it scrolls. '
        'The bar with Android apps at the bottom and the clock at the top are not ours. An empty drawing page is right. '
        f'These were checked before and are fine: {fine} '
        'Most of the time nothing is broken, and then you name nothing. Do not write or change any file. '
        'End with these lines and nothing after them: NUMBER: <the number in number.jpg>, then at most '
        f'{MOST} lines like PROBLEM <file name without .jpg>: <what is broken and where, in one short sentence>.'
    )
    answer = subprocess.run(
        ['timeout', '--signal=INT', '--kill-after=20s', '6m' if thorough else '4m', 'opencode', 'run', '--model', MODEL, prompt],
        cwd=folder, capture_output=True, text=True, errors='replace', stdin=subprocess.DEVNULL)
    text = re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', answer.stdout)
    print(f'--- {group}\n{text[-3000:]}\n{answer.stderr[-1000:]}')
    if not re.search(rf'NUMBER:\W*{code}\b', text):
        print(f'{group}: the pictures were not really seen, nothing is kept.')
        if LIMIT.search(text + answer.stderr):
            print('The free limit is used up, so the rest is not tried.')
            stopped.set()
        return None
    found = []
    for name, what in re.findall(r'^\W*PROBLEM\W+([a-z0-9-]+?)(?:\.jpg)?\W*:\W*(.+)$', text, re.M):
        line = f'{name}: DeepSeek sees: {re.sub(chr(0x2014), ",", what).strip()[:130]}'
        if name in files and line not in found:
            found.append(line)
    return found[:MOST]


jobs = sets()
# Two at a time: more would hit the free limit it shares with the runs.
with ThreadPoolExecutor(2) as pool:
    answers = list(pool.map(look, jobs))
seen = [line for answer in answers for line in answer or []]
os.makedirs(os.path.dirname(target), exist_ok=True)
with open(os.path.join(os.path.dirname(target), 'looked.txt'), 'w', encoding='utf8') as out:
    looked = sum(answer is not None for answer in answers)
    out.write(f'DeepSeek really looked at {looked} of {len(jobs)} groups of pictures.\n')
if seen:
    with open(target, 'w', encoding='utf8') as out:
        out.write('\n'.join(seen) + '\n')
print('\n'.join(seen) or 'Nothing broken was seen.')
