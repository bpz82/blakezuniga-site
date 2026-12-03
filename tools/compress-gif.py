# t751u: helper for tools/compress-email1-title-gif.mjs. python3 -I compress-gif.py SRC OUT PAPER_HEX WIDTH FRAME_STEP COLOURS dither|none
# Takes every STEP-th frame, resizes to WIDTH, rescales the source paper colour (pixel 0,0) to PAPER_HEX, one global palette
# (the exact paper kept in it), writes a looping GIF with the summed delay.
import sys, os
from PIL import Image, ImageSequence
src, out, paper, W, step, ncol, dith = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6]), sys.argv[7]
p = tuple(int(paper[i:i+2], 16) for i in (1, 3, 5))
im = Image.open(src); d = im.info['duration']
fr = [f.convert('RGB').copy() for f in ImageSequence.Iterator(im)][::step]
bg = fr[0].getpixel((0, 0))
H = round(fr[0].height * W / fr[0].width)
def fix(f):
    ch = [c.point(lambda v, k=p[i]/bg[i]: min(255, round(v*k))) for i, c in enumerate(f.split())]   # paper first, then resize
    g = Image.merge('RGB', ch).resize((W, H), Image.LANCZOS)
    px = g.load()
    for y in range(H):                       # the resize can leave the paper 1 level off: snap those pixels to the exact paper
        for x in range(W):
            v = px[x, y]
            if abs(v[0]-p[0]) <= 2 and abs(v[1]-p[1]) <= 2 and abs(v[2]-p[2]) <= 2: px[x, y] = p
    return g
fr = [fix(f) for f in fr]
n = len(fr); sheet = Image.new('RGB', (W, H*min(n, 12)))
for i, f in enumerate(fr[::max(1, n//12)][:12]): sheet.paste(f, (0, i*H))
pal = sheet.quantize(ncol, method=Image.MEDIANCUT, dither=Image.NONE)
pl = pal.getpalette()[:ncol*3]; ncol = len(pl)//3
best = min(range(ncol), key=lambda i: sum((pl[i*3+j]-p[j])**2 for j in range(3)))
pl[best*3:best*3+3] = list(p)
pal = Image.new('P', (1, 1)); pal.putpalette(pl + [0]*(768-len(pl)))   # a fresh palette image so the exact paper entry is the one used
cols = [tuple(pl[i*3:i*3+3]) for i in range(ncol)]
cache = {}
def nearest(v):                              # exact nearest palette index (Pillow's own palette lookup is coarse and would miss the paper)
    if v not in cache: cache[v] = min(range(ncol), key=lambda i: sum((cols[i][j]-v[j])**2 for j in range(3)))
    return cache[v]
def to_p(f):
    o = Image.new('P', f.size); o.putpalette(pl + [0]*(768-len(pl)))
    o.putdata([nearest(v) for v in f.getdata()])
    return o
q = [to_p(f) for f in fr]
q[0].save(out, save_all=True, append_images=q[1:], duration=d*step, loop=0, optimize=True, disposal=1)
print(out, len(q), d*step, W, H, os.path.getsize(out))
