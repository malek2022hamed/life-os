"""Reads what is on the CI phone's screen and says what to do next to press a button.

look.py <ui.xml> <app package, or * for any window> <lowest y to tap> <page: settings or -> <text> [<text>...]
prints one of: tap X Y | wait X Y | reopen | settings X Y | up | down
"""
import re
import sys
import xml.etree.ElementTree as ET

path, pkg, low, page, wants = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5:]
try:
    every = list(ET.parse(path).iter('node'))
except Exception:
    every = []


def label(n):
    return ((n.get('text') or '') + ' ' + (n.get('content-desc') or '')).strip()


def box(n):
    return tuple(map(int, re.findall(r'-?\d+', n.get('bounds'))))


def mid(n):
    a, b, c, d = box(n)
    return (a + c) // 2, (b + d) // 2


# the emulator's own "Pixel Launcher isn't responding" box covers the app: press its Wait button
if any('responding' in label(n) for n in every):
    for n in every:
        if n.get('text') == 'Wait':
            print('wait', *mid(n))
            sys.exit()

nodes = [n for n in every if pkg == '*' or n.get('package') == pkg]
if pkg != '*' and not nodes:
    print('reopen')
    sys.exit()

# another page is open (a slow one, or Android closed the app meanwhile): go to Settings first
if page == 'settings' and not any(label(n) in ('اللوجو 12', 'Logo 12') for n in nodes):
    for n in nodes:
        if label(n) in ('الإعدادات', 'Settings') and mid(n)[1] > 2100:
            print('settings', *mid(n))
            sys.exit()

found, hidden, shown = [], [], []
for i, n in enumerate(nodes):
    text = label(n)
    if not text:
        continue
    x1, y1, x2, y2 = box(n)
    y = (y1 + y2) // 2
    seen = y2 > y1 and 80 < y
    if any(w in text for w in wants):
        if seen and y < low:
            # the one that says exactly this comes first ("Allow", not "Allow NOUS to send you notifications?")
            found.append((text not in wants, i, (x1 + x2) // 2, y))
        else:
            hidden.append(i)
    if seen and y < 2100 and y2 - y1 < 1500:  # not the page itself, which also has a name
        shown.append(i)
if found:
    print('tap', *min(found)[2:])
# scrolled past it: the page lists everything in order, also what is out of sight
elif hidden and shown and max(hidden) < min(shown):
    print('up')
else:
    print('down')
