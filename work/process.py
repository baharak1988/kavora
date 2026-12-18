import cv2, numpy as np, os, json, sys
from PIL import Image
from concurrent.futures import ProcessPoolExecutor

SRC = 'work/src'
OUT_D = 'site/assets/frames/desktop'
OUT_M = 'site/assets/frames/mobile'
TARGET = np.array([200, 194, 192], np.float32)  # #c8c2c0
BASE = np.array([200, 193, 190], np.float32)    # measured flat background in the source
GAIN = TARGET / BASE
N = 361


def keyed_rgba(im):
    """RGBA image whose background is transparent, so the frame melts into #c8c2c0.
    - background noise (distance <= 3) -> alpha 0
    - faint shadow tails (3..12) -> soft alpha
    - near the frame border, weak/shadow pixels fade out; real objects stay
    """
    arr = np.asarray(im.convert('RGB')).astype(np.float32)
    h, w = arr.shape[:2]
    d = np.abs(arr - TARGET).max(axis=2)
    alpha = np.ones((h, w), np.float32)
    alpha[d <= 3.05] = 0.0
    mid = (d > 3.05) & (d < 12.0)
    alpha[mid] = (d[mid] - 3.05) / 8.95
    F = max(12.0, 70.0 * w / 1600.0)
    xs = np.arange(w, dtype=np.float32)
    ys = np.arange(h, dtype=np.float32)
    ex = np.clip(np.minimum(xs, w - 1 - xs) / F, 0, 1)[None, :]
    eb = np.clip(np.minimum(ys, h - 1 - ys) / F, 0, 1)[:, None]
    et = np.clip(ys / F, 0, 1)[:, None]
    e = np.minimum(ex, eb)
    e = np.where(d < 38.0, np.minimum(e, et), e)
    alpha = np.where(d < 70.0, alpha * e, alpha)
    rgba = np.dstack([arr.astype(np.uint8), np.round(alpha * 255.0).astype(np.uint8)])
    return Image.fromarray(rgba, 'RGBA')


def process(idx):
    p = f'{SRC}/f_{idx:04d}.png'
    bgr = cv2.imread(p)
    rgb = bgr[:, :, ::-1].astype(np.float32)
    h, w = rgb.shape[:2]
    out = rgb * GAIN
    diff = np.max(np.abs(out - TARGET), axis=2)
    out[diff <= 2.21] = TARGET  # clean leftover compression noise in empty areas
    out = np.clip(out, 0, 255).round().astype(np.uint8)

    # measured box around the objects and their visible shadows
    mask = (diff > 70).astype(np.uint8)  # pixels that clearly differ from the background (no soft shadows)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    num, lab, stats, cent = cv2.connectedComponentsWithStats(mask, 8)
    x0, y0, x1, y1 = w, h, 0, 0
    for i in range(1, num):
        if stats[i, cv2.CC_STAT_AREA] >= 60:
            x0 = min(x0, stats[i, cv2.CC_STAT_LEFT]); y0 = min(y0, stats[i, cv2.CC_STAT_TOP])
            x1 = max(x1, stats[i, cv2.CC_STAT_LEFT] + stats[i, cv2.CC_STAT_WIDTH])
            y1 = max(y1, stats[i, cv2.CC_STAT_TOP] + stats[i, cv2.CC_STAT_HEIGHT])
    if x1 <= x0:
        x0 = y0 = 0; x1 = w; y1 = h
    x0 = max(0, x0 - 4); y0 = max(0, y0 - 4); x1 = min(w, x1 + 4); y1 = min(h, y1 + 4)
    box = [round(x0 / w, 4), round(y0 / h, 4), round((x1 - x0) / w, 4), round((y1 - y0) / h, 4)]

    im = Image.fromarray(out)
    keyed_rgba(im.resize((1600, 900), Image.LANCZOS)).save(
        f'{OUT_D}/f_{idx:04d}.webp', 'WEBP', quality=92, method=4)
    keyed_rgba(im.resize((1040, 585), Image.LANCZOS)).save(
        f'{OUT_M}/f_{idx:04d}.webp', 'WEBP', quality=88, method=4)
    return idx, box


if __name__ == '__main__':
    a, b = 0, N
    if len(sys.argv) > 2:
        a, b = int(sys.argv[1]), int(sys.argv[2])
    boxes = [None] * N
    with ProcessPoolExecutor(max_workers=4) as ex:
        for idx, box in ex.map(process, range(a, b)):
            boxes[idx] = box
    if a == 0 and b == N:
        moments = [
            {'id': 1, 'start': 0.00, 'end': 0.75, 'f0': 0, 'f1': 29},
            {'id': 2, 'start': 2.20, 'end': 3.00, 'f0': 107, 'f1': 118},
            {'id': 3, 'start': 4.25, 'end': 5.00, 'f0': 194, 'f1': 222},
            {'id': 4, 'start': 6.10, 'end': 6.85, 'f0': 258, 'f1': 285},
            {'id': 5, 'start': 8.20, 'end': 8.90, 'f0': 353, 'f1': 360},
        ]
        data = {'frames': N, 'w': 1280, 'h': 720, 'bg': '#c8c2c0', 'boxes': boxes, 'moments': moments}
        with open('site/data/frames.js', 'w', encoding='utf-8') as f:
            f.write('/* Measured from the source video by work/process.py. Boxes are [x, y, width, height], normalized 0..1. */\n')
            f.write('window.KAVORA_FRAMES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
        for m in moments:
            print('moment', m['id'], [boxes[i] for i in (m['f0'], (m['f0'] + m['f1']) // 2, m['f1'])])
    print('done', a, b)
