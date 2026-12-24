"""Rebuild the Snowcat themes and wallpapers: python3 build.py

Wallpapers have no viewBox on purpose: they render at real CSS pixels, so the cat
keeps its size and stays pinned to the composer at any window size.
"""
import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).parent
BLUE, INK, CREAM = "#3358FF", "#121214", "#F2EEE4"
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
COMPOSER_TOP = 100   # px from the pane bottom to the top edge of an empty composer
CAT_RIGHT = 84       # px from the right edge of chatColumn (48 px of it is margin)

BODY = """
..A..........A......
..AA........AA......
..AAA......AAA......
...AAAAAAAAAA.......
..AAAAAAAAAAAA......
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAA.....
.AAAAAAAAAAAAAAAA...
..AAAAAAAAAAAA......
""".split()
TAIL_UP = [(18, 7), (18, 8), (17, 9), (17, 10)]
TAIL_OUT = [(19, 7), (18, 8), (17, 9), (17, 10)]
EYES_OPEN = [(5, 6), (5, 7), (10, 6), (10, 7)]
EYES_SHUT = [(5, 7), (10, 7)]
EYES_HAPPY = [(5, 6), (4, 7), (6, 7), (10, 6), (9, 7), (11, 7)]

# Wallpapers stay still on purpose: any animation inside one makes the app redraw
# the whole picture every frame. The small cat from shell/ is the one that moves.
STYLE = ".joy,.shut{opacity:0}.tw{opacity:.85}"

THEMES = {
    "dark": {
        "seeds": {
            "background": "#191919", "foreground": "#F0F0F0", "primary": "#4463FF",
            "primaryForeground": "#FFFFFF", "codeForeground": "#A9B8FF",
            "sidebar": "#1F1F1F", "card": "#252525", "homeGlow": "#3358FF26",
            "border": "#FFFFFF14", "cardBorder": "#FFFFFF1A", "link": "#9FB0FF",
            "success": "#7FD6A2", "warning": "#F2C063", "error": "#FF7A70",
            "sidebarStrong": "#1C1C1C", "cardStrong": "#2A2A2A",
            "borderStrong": "#FFFFFF24", "cardBorderStrong": "#FFFFFF2E",
        },
        "syntax": {
            "comment": "#8E8B84", "punctuation": "#BDB9AE", "property": "#9FB0FF",
            "deleted": "#FF7A70", "inserted": "#7FD6A2", "tag": "#8AA0FF",
            "constant": "#F2C063", "number": "#F2C063", "string": "#A8D8B0",
            "attrName": "#F2C063", "builtin": "#8FD3E8", "operator": "#BDB9AE",
            "variable": "#F0F0F0", "attrValue": "#A8D8B0", "keyword": "#8AA0FF",
            "function": "#C9D2FF", "className": "#8FD3E8", "regex": "#FF9A8A",
        },
        "sky": BLUE, "star": CREAM, "cat": BLUE, "perch": "#5C7BFF",
    },
    "light": {
        "seeds": {
            "background": CREAM, "foreground": INK, "primary": "#2446E0",
            "primaryForeground": "#FFFFFF", "codeForeground": "#2446E0",
            "sidebar": "#EAE5D8", "card": "#FFFDF7", "homeGlow": "#3358FF1F",
            "border": "#12121418", "cardBorder": "#12121420", "link": "#2446E0",
            "success": "#1C7045", "warning": "#8A5600", "error": "#C22A21",
            "sidebarStrong": "#E6E0D1", "cardStrong": "#FFFFFF",
            "borderStrong": "#12121433", "cardBorderStrong": "#1212143D",
        },
        "syntax": {
            "comment": "#6F6B62", "punctuation": "#4B4A47", "property": "#2446E0",
            "deleted": "#C22A21", "inserted": "#1C7045", "tag": "#2446E0",
            "constant": "#8A5600", "number": "#8A5600", "string": "#1C7045",
            "attrName": "#8A5600", "builtin": "#0F6A80", "operator": "#4B4A47",
            "variable": INK, "attrValue": "#1C7045", "keyword": "#2446E0",
            "function": "#3A2FA8", "className": "#0F6A80", "regex": "#C22A21",
        },
        "sky": BLUE, "star": "#2446E0", "cat": BLUE, "perch": BLUE,
    },
}


def cells(rows):
    return [(x, y) for y, row in enumerate(rows) for x, c in enumerate(row) if c != "."]


def path(points, size):
    pts, out = set(points), []
    for x, y in sorted(pts, key=lambda p: (p[1], p[0])):
        if (x - 1, y) in pts:
            continue
        n = 1
        while (x + n, y) in pts:
            n += 1
        out.append(f"M{x * size} {y * size}h{n * size}v{size}h-{n * size}z")
    return "".join(out)


def cat(size, fill, sticker):
    def frame(cls, points, eyes):
        d = path(points, size)
        edge = f'<path d="{d}" fill="#fff" stroke="#fff" stroke-width="{size * 1.5}" stroke-linejoin="round"/>' if sticker else ""
        faces = "".join(f'<path class="{c}" d="{path(e, size)}" fill="{INK}"/>' for c, e in eyes)
        return f'<g class="{cls}">{edge}<path d="{d}" fill="{fill}" shape-rendering="crispEdges"/>{faces}</g>'

    body = cells(BODY)
    return (frame("calm", body + TAIL_UP, [("open", EYES_OPEN), ("shut", EYES_SHUT)])
            + frame("joy", body + TAIL_OUT, [("smile", EYES_HAPPY)]))


def noise(seed):
    rnd = random.Random(seed)
    grid = [[rnd.random() for _ in range(64)] for _ in range(64)]

    def sample(x, y):
        x0, y0 = math.floor(x), math.floor(y)
        fx, fy = (t * t * (3 - 2 * t) for t in (x - x0, y - y0))
        g = lambda i, j: grid[j % 64][i % 64]
        top = g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx
        low = g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx
        return top * (1 - fy) + low * fy

    return sample


def clouds(width=2600, height=330, step=6, dot=3):
    """Dithered clouds, centred on x=0, thinning out downwards and around the cat."""
    n, out = noise(13), []
    for j in range(height // step):
        for i in range(width // step):
            x, y = i * step - width // 2, j * step
            v = 0.65 * n(i / 44, j / 22) + 0.35 * n(i / 17 + 9, j / 10 + 9)
            clear = min(1, max(0, (abs(x) - 110) / 260))
            if (v - 0.36) * 3.2 * (1 - y / height) * clear > (BAYER[j % 4][i % 4] + 1) / 17:
                out.append(f"M{x} {y}h{dot}v{dot}h-{dot}z")
    return "".join(out)


def stars(count, height, gap, color, seed):
    """Sparse pixel stars centred on x=0; |x| < gap stays empty for reading."""
    rnd, still, twinkle = random.Random(seed), [], []
    while len(still) + len(twinkle) < count:
        x, y = rnd.randrange(-1300, 1300, 2), rnd.randrange(0, height, 2)
        if abs(x) >= gap:
            (twinkle if rnd.random() < 0.12 else still).append(f"M{x} {y}h2v2h-2z")
    third = max(1, len(twinkle) // 3)
    groups = "".join(
        f'<path class="tw" d="{"".join(twinkle[k * third:(k + 1) * third])}"/>'
        for k in range(3))
    return f'<g fill="{color}" shape-rendering="crispEdges"><path opacity=".34" d="{"".join(still)}"/>{groups}</g>'


def svg(content):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><style>{STYLE}</style>{content}</svg>'


def anchor(x, y, content):
    return f'<svg x="{x}" y="{y}" overflow="visible">{content}</svg>'


def wallpapers(t):
    home = anchor("50%", 0, f'<path d="{clouds()}" fill="{t["sky"]}" shape-rendering="crispEdges"/>'
                  + stars(420, 1400, 0, t["star"], 5)
                  ) + anchor("50%", "9%", f'<g transform="translate(-72 0) rotate(-6 72 52)">{cat(8, t["cat"], True)}</g>')
    chat = anchor("50%", 0, stars(300, 1500, 400, t["star"], 8))
    column = anchor("100%", "100%", f'<g id="sc-perch" transform="translate(-{CAT_RIGHT + 48} -{COMPOSER_TOP + 13 * 3 - 1})">{cat(3, t["perch"], False)}</g>')
    return {"home": home, "chat": chat, "column": column}


def main():
    for mode, t in THEMES.items():
        for name, content in wallpapers(t).items():
            (ROOT / f"assets/snowcat-{mode}-{name}.svg").write_text(svg(content))
        layer = lambda name: {"src": f"assets/snowcat-{mode}-{name}.svg", "rendering": "auto", "opacity": 1}
        theme = {"id": f"snowcat-{mode}", "label": "Snowcat", "mode": mode, "seeds": t["seeds"], "syntax": t["syntax"],
                 "wallpapers": {"home": layer("home"), "chat": layer("chat"), "chatColumn": layer("column")}}
        (ROOT / f"themes/snowcat-{mode}.json").write_text(json.dumps(theme, indent=2))
    perch = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 39" width="60" height="39">{cat(3, "#5C7BFF", False)}</svg>'
    (ROOT / "shell/cat.svg").write_text(perch)
    logo = f'<rect width="128" height="128" rx="28" fill="{INK}"/><g transform="translate(20 35)"><path d="{path(cells(BODY) + TAIL_UP, 5)}" fill="{BLUE}"/><path d="{path(EYES_HAPPY, 5)}" fill="{INK}"/></g>'
    (ROOT / "assets/logo.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">{logo}</svg>')


if __name__ == "__main__":
    main()
