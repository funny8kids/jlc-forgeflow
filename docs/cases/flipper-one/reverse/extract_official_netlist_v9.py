# -*- coding: utf-8 -*-
"""从官方原理图 PDF 的矢量层还原网表 v4。

颜色语义（实测）：
- 黑 (0,0,0)   = 器件引脚线（IC pin line、电阻两端引线）
- 藏青 (0,0,0.5) = 导线（部分区域）
- 蓝 (0,0,1)   = 导线 + 2 脚无源件符号体（电阻锯齿/LED 三角）
- 红/暗红      = NC 叉标记、IC/二极管符号体（不导电）
- 绿           = 注释（不导电）

接线规则：
- 导线集 = 黑 + 藏青 + 蓝；
- 2 脚器件（R/C/L/VD）包围盒内的线段整体剪除（符号体不导电），
  盒外端点保留 → 两侧网络不再被符号短路；
- 引脚直接吸附最近导线（点到线段 ≤6.6pt）；其余走引线两跳；
- 残余同根 2 脚器件强制换根；只有 1 个脚的 N$ 网 = NC 脚，剔除。
"""
import io
import json
import math
import re
from collections import defaultdict

from pdfminer.high_level import extract_pages
from pdfminer.layout import LTCurve, LTLine, LTTextLine

PDF = r'H:\游戏\嘉立创\_reference\official-sch.pdf'
OUT = r'H:\游戏\嘉立创\_reference\official-netlist9.json'
TOL = 2.0

DES = ['NUT1','NUT2','NUT3','NUT4','SH1','SH2','SH3','SH4','ZQ1','SW1','SW2','VT1','VT2','VT3','VT4','VD1','VD2','VD3','VD4','VD5','VD6','VD7','VD8','VD9','VD10','VD11','VD12','VD13','X1','X2','X3','U1','U2','U3','L1'] + ['C%d' % i for i in range(1, 30)] + ['R%d' % i for i in range(1, 50)]
DES.sort(key=len, reverse=True)

X1_PIN_RE = re.compile(r'^0([SABCD]\d+(0[A-D]\d+)?)$')


TWO_PIN_CLASSES = re.compile(r'^(R([1-9]|[1-4]\d)|C([1-9]|1\d|2\d)|L1|VD([1-9]|1[0-3]))$')


def split_pin(s):
    if not s.startswith('PI'):
        return None
    body = s[2:]
    for d in DES:
        if not body.startswith(d):
            continue
        rest = body[len(d):]
        if not rest.isdigit() or not (1 <= len(rest) <= 3):
            if d == 'X1':
                m = X1_PIN_RE.match(rest)
                if m:
                    return 'X1.' + m.group(1).replace('0', '_')
            continue
        two_pin = bool(TWO_PIN_CLASSES.match(d))
        if two_pin and len(rest) != 2:
            continue  # 两位脚号必须两位补零，防止 R4+01 被 R40+1 抢走
        if not two_pin and len(rest) == 2 and rest[0] == '0':
            pass  # 多脚件允许补零
        return d + '.' + str(int(rest))
    return None


def line_class(col):
    if not isinstance(col, (list, tuple)) or len(col) < 3:
        return 'gfx'
    r, g, b = col[0], col[1], col[2]
    if g > 0.5 and r < 0.2 and b < 0.2:
        return 'note'
    if r <= 0.12 and g <= 0.12 and b <= 0.12:
        return 'wire'  # 黑
    if b >= 0.45 and r <= 0.05 and g <= 0.05:
        return 'wire'  # 藏青/蓝
    if r >= 0.85 and g >= 0.85 and b <= 0.15:
        return 'wire'  # 黄（高亮电源干线）
    return 'gfx'


raw_lines = []
gfx = []
texts = []
_bars = []
_stems = []


def walk(el):
    if isinstance(el, (LTLine, LTCurve)):
        cls = line_class(getattr(el, 'stroking_color', None))
        if cls == 'note':
            return
        try:
            pts = el.pts
        except Exception:
            pts = [(el.x0, el.y0), (el.x1, el.y1)]
        col = getattr(el, 'stroking_color', None)
        if isinstance(col, list):
            col = tuple(col)
        if cls == 'wire':
            for a, b in zip(pts, pts[1:]):
                raw_lines.append((a[0], a[1], b[0], b[1], col or ()))
        else:
            for a, b in zip(pts, pts[1:]):
                gfx.append((a[0], a[1], b[0], b[1]))
                if isinstance(col, tuple) and len(col) >= 3 and abs(col[0]-0.5) < 0.08 and col[1] < 0.05 and col[2] < 0.05:
                    if abs(b[1]-a[1]) < 0.6 and 2.0 <= abs(b[0]-a[0]) <= 12.0:
                        _bars.append(((a[0]+b[0])/2, (a[1]+b[1])/2, abs(b[0]-a[0])))
                if isinstance(col, tuple) and len(col) >= 3 and col[0] < 0.6 and col[1] < 0.1 and col[2] < 0.1:
                    if abs(b[0]-a[0]) < 0.6 and 2.0 <= abs(b[1]-a[1]) <= 20.0:
                        _stems.append((a[0], a[1], b[0], b[1]))
        return
    if isinstance(el, LTTextLine):
        s = el.get_text().strip()
        if s:
            for tok in s.split():
                texts.append(((el.x0 + el.x1) / 2, (el.y0 + el.y1) / 2, tok))
        return
    for child in getattr(el, '_objs', []):
        walk(child)


for page in extract_pages(PDF):
    for el in page:
        walk(el)

pin_texts = {}
label_items = []
for cx, cy, s in texts:
    sp = split_pin(s)
    if sp:
        pin_texts.setdefault(sp, (cx, cy))
    else:
        if s.startswith('NL'):
            label_items.append((cx, cy, s))

# 2 脚器件包围盒（引脚文字外扩 5pt）：内部线段整段剪除
pin_devs = defaultdict(list)
for pin, (cx, cy) in pin_texts.items():
    pin_devs[pin.split('.')[0]].append((cx, cy))
def is_symbol_seg(x1, y1, x2, y2, col):
    """2 脚件锯齿/三角形：短、非正交、斜率比大（>1.35）"""
    if not (isinstance(col, (list, tuple)) and len(col) >= 3):
        return False
    if not (col[2] >= 0.45 and col[0] <= 0.05 and col[1] <= 0.05):
        return False  # 只对蓝色系生效
    dx = abs(x2 - x1)
    dy = abs(y2 - y1)
    ln = (dx * dx + dy * dy) ** 0.5
    if ln > 9 or ln < 1.0:
        return False
    lo, hi = min(dx, dy), max(dx, dy)
    if lo < 1.0:
        return False
    return hi / lo > 1.35


gnd_syms = []
_h = sorted(_bars)
_used = [False]*len(_h)
_cl = []
for i, (cx, cy, w) in enumerate(_h):
    if _used[i]:
        continue
    grp = [(cx, cy, w)]
    _used[i] = True
    for j in range(i+1, len(_h)):
        if _used[j]:
            continue
        x, y, ww = _h[j]
        if abs(x-cx) < 1.5 and abs(y-cy) < 6.5:
            grp.append((x, y, ww))
            _used[j] = True
    _cl.append(grp)
for g in _cl:
    if len(g) >= 2:
        ws = sorted(w for _, _, w in g)
        if ws[-1] >= 5.5 and ws[0] <= ws[-1]-1.5:
            gx = sum(x for x,_,_ in g)/len(g)
            gy = max(y for _,y,_ in g)  # 顶杠 y
            top = None
            for (sx1, sy1, sx2, sy2) in _stems:
                if abs(sx1-gx) < 1.4 and min(sy1, sy2) >= gy-0.8 and max(sy1, sy2) <= gy+15.0:
                    yy = max(sy1, sy2)
                    if top is None or yy > top:
                        top = yy
            if top is None:
                top = gy + 8.0
            gnd_syms.append((gx, top))
print('gnd symbols', len(gnd_syms))

wires = []
dropped = 0
for (x1, y1, x2, y2, col) in raw_lines:
    if is_symbol_seg(x1, y1, x2, y2, col):
        dropped += 1
        continue
    wires.append((x1, y1, x2, y2))

print('raw wire segs', len(raw_lines), 'symbol segs dropped', dropped, 'kept', len(wires))


def key(x, y):
    return (round(x / TOL), round(y / TOL))


parent = {}
point_by_key = {}


def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a


def union(a, b):
    ra, rb = find(a), find(b)
    if ra != rb:
        parent[rb] = ra


for x1, y1, x2, y2 in wires:
    a, b = key(x1, y1), key(x2, y2)
    parent.setdefault(a, a)
    parent.setdefault(b, b)
    union(a, b)
    point_by_key.setdefault(a, (x1, y1))
    point_by_key.setdefault(b, (x2, y2))


def pt_seg(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    L2 = dx * dx + dy * dy
    if L2 <= 1e-9:
        return math.hypot(px - x1, py - y1)
    t = ((px - x1) * dx + (py - y1) * dy) / L2
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


CELL = 16.0
wire_buckets = defaultdict(list)
for w in wires:
    cx, cy = (w[0] + w[2]) / 2, (w[1] + w[3]) / 2
    wire_buckets[(int(cx // CELL), int(cy // CELL))].append(w)
gfx_buckets = defaultdict(list)
for g in gfx:
    cx, cy = (g[0] + g[2]) / 2, (g[1] + g[3]) / 2
    gfx_buckets[(int(cx // CELL), int(cy // CELL))].append(g)


def near(buckets, px, py, radius=14.0):
    bx, by = int(px // CELL), int(py // CELL)
    span = int(radius // CELL) + 2
    for dx in range(-span, span + 1):
        for dy in range(-span, span + 1):
            for s in buckets.get((bx + dx, by + dy), ()):
                x1, y1, x2, y2 = s
                if min(x1, x2) - radius <= px <= max(x1, x2) + radius and min(y1, y2) - radius <= py <= max(y1, y2) + radius:
                    yield s


root_len = defaultdict(float)
root_nseg = defaultdict(int)
for (x1, y1, x2, y2) in wires:
    r = find(key(x1, y1))
    root_len[r] += math.hypot(x2 - x1, y2 - y1)
    root_nseg[r] += 1


def _is_floater(r):
    return root_nseg.get(r, 0) <= 1 and root_len.get(r, 0) < 10.0


def nearest_wire_root(px, py, maxd):
    cands = []
    for (x1, y1, x2, y2) in near(wire_buckets, px, py, maxd + 2):
        d = pt_seg(px, py, x1, y1, x2, y2)
        if d <= maxd:
            cands.append((d, x1, y1, x2, y2))
    if not cands:
        return None, None
    cands.sort()
    for d, x1, y1, x2, y2 in cands:
        r = find(key(x1, y1))
        if not _is_floater(r):
            return r, d
    d, x1, y1, x2, y2 = cands[0]
    return find(key(x1, y1)), d


def leader_attach(px, py):
    best_root, best_d = None, 1e9
    for (x1, y1, x2, y2) in near(gfx_buckets, px, py, 4.0):
        d1 = math.hypot(px - x1, py - y1)
        d2 = math.hypot(px - x2, py - y2)
        near_end = min(d1, d2)
        far = (x2, y2) if d1 < d2 else (x1, y1)
        nearx, neary = (x1, y1) if d1 < d2 else (x2, y2)
        if near_end > 3.2:
            continue
        for tipx, tipy in (far, (nearx, neary)):
            root, wd = nearest_wire_root(tipx, tipy, 3.5)
            if root is not None and wd < best_d:
                best_root, best_d = root, wd
    return best_root


KNOWN = ['CPU_RESET_L','MCU_RESET_L','BOOTSEL','DEBUG','GND','GND_COVER','VBUS_5V0','VCC_3V3','VCC3V3_CONTROL',
         'DVDD_1V1','VREG_AVDD','VREG_LX','VREG_FB','VREG_VIN','VREG_PGND','QSPI_IOVDD','XIN','XOUT','RUN','SWCLK','SWDIO',
         'MCU_SWCLK','MCU_SWDIO','MCU_SWD_SWCLK','MCU_SWD_SWDIO','MCU_UART_RX','MCU_UART_TX','MCU_GPIO40_ADC0','MCU_GPIO41_ADC1',
         'QSPI_SCLK','QSPI_SD0','QSPI_SD1','QSPI_SD2','QSPI_SD3','QSPI_SS0','USB_D_P','USB_D_N','USB_DP52','USB_DM51','USB_OTP_VDD',
         'UART0_TX','UART0_RX','UART1_TX','UART1_RX','UART0_TX_M0_DEBUG','UART0_RX_M0_DEBUG',
         'GPIO0_D2','GPIO0_D3','GPIO0_D2_DEBUG','GPIO0_D3_DEBUG','ADC_AVDD']
KNOWN += ['GPIO%d' % i for i in range(0, 60)]
KNOWN += ['GPIO%02d' % i for i in range(0, 48)]
DECODE = {'NL' + n.replace('_', '0'): n for n in KNOWN}
NAME_SET = set(KNOWN)


def decode_label(tok):
    if tok in DECODE:
        return DECODE[tok]
    if tok.startswith('NL'):
        body = tok[2:].replace('0', '_')
        if body in NAME_SET:
            return body
    return None


label_items = [(cx, cy, lab) for cx, cy, t in label_items if (lab := decode_label(t))]

pin_root = {}
attach_mode = defaultdict(int)
for pin, (cx, cy) in pin_texts.items():
    root, d = nearest_wire_root(cx, cy, 6.6)
    if root is not None:
        pin_root[pin] = root
        attach_mode['direct'] += 1
        continue
    root = leader_attach(cx, cy)
    if root is not None:
        pin_root[pin] = root
        attach_mode['leader'] += 1

nc_pins = sorted(p for p in pin_texts if p not in pin_root)

by_dev = defaultdict(dict)
for pin, root in pin_root.items():
    by_dev[pin.split('.')[0]][pin] = root
forced = []
for dev, pins in by_dev.items():
    if len(pins) != 2 or dev[0] not in 'RCLV':
        continue
    (p1, r1), (p2, r2) = list(pins.items())
    if r1 != r2:
        continue
    cx, cy = pin_texts[p2]
    best, bestd = None, 12.0
    for (x1, y1, x2, y2) in near(wire_buckets, cx, cy, 13):
        d = pt_seg(cx, cy, x1, y1, x2, y2)
        if d >= bestd:
            continue
        r = find(key(x1, y1))
        if r == r1:
            continue
        best, bestd = r, d
    if best is not None:
        pin_root[p2] = best
        forced.append((p2, round(bestd, 1)))
    else:
        forced.append((p2, 'no-alt'))

root_points0 = defaultdict(list)
for k, p in point_by_key.items():
    root_points0[find(k)].append(p)
root_segs0 = defaultdict(list)
for w in wires:
    root_segs0[find(key(w[0], w[1]))].append(w)


def _pt_seg(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    L2 = dx * dx + dy * dy
    if L2 <= 1e-9:
        return math.hypot(px - x1, py - y1)
    t = ((px - x1) * dx + (py - y1) * dy) / L2
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def _root_near(root, gx, gy, thr):
    for px, py in root_points0.get(root, []):
        if (px - gx) ** 2 + (py - gy) ** 2 <= thr * thr:
            return True
    for (x1, y1, x2, y2) in root_segs0.get(root, []):
        if _pt_seg(gx, gy, x1, y1, x2, y2) <= thr:
            return True
    return False


GND_ROOT = 'GND_DIRECT'
gnd_cnt = 0
for root in list(set(pin_root.values())):
    rpins = [p for p, r in pin_root.items() if r == root]
    if any(p.startswith('VT') for p in rpins):
        continue  # 小符号歧义，不并入，防止栅极短路
    hit = False
    for (gx, gy) in gnd_syms:
        if _root_near(root, gx, gy, 5.5):
            hit = True
            break
    if hit:
        gnd_cnt += 1
        for pin, r in list(pin_root.items()):
            if r == root:
                pin_root[pin] = GND_ROOT
print('roots merged into GND', gnd_cnt)

root_pins = defaultdict(list)
for pin, root in pin_root.items():
    root_pins[root].append(pin)

root_points = defaultdict(list)
for k, p in point_by_key.items():
    root_points[find(k)].append(p)
root_segs = defaultdict(list)
for w in wires:
    root_segs[find(key(w[0], w[1]))].append(w)


def dist_root_to_pt(root, x, y):
    best = 1e18
    for px, py in root_points.get(root, []):
        d = (px - x) ** 2 + (py - y) ** 2
        if d < best:
            best = d
    best = best ** 0.5
    for (x1, y1, x2, y2) in root_segs.get(root, []):
        d = pt_seg(x, y, x1, y1, x2, y2)
        if d < best:
            best = d
    return best


root_labels = defaultdict(list)
for cx, cy, lab in label_items:
    # 定向命名：标签在其导线正上方 3.5pt（y-up），先按行选根，再按 x 就近
    want_y = cy - 3.5
    best_root = None
    bestscore = 1e9
    for root in root_pins.keys():
        d = dist_root_to_pt(root, cx, cy)
        ry = None
        rex = 0.0
        for (x1, y1, x2, y2) in root_segs.get(root, []):
            if x1 - 2 <= cx <= x2 + 2 or x2 - 2 <= cx <= x1 + 2:
                yy = (y1 + y2) / 2
                if ry is None or abs(yy - want_y) < abs(ry - want_y):
                    ry = yy
        if ry is None:
            continue
        score = abs(ry - want_y)
        if score < 5.5 and score < bestscore:
            bestscore = score
            best_root = root
    if best_root is None:
        # 回退：普通最近根
        for root in root_pins.keys():
            d = dist_root_to_pt(root, cx, cy)
            if d < 40.0 and d < bestscore:
                bestscore = d
                best_root = root
    if best_root is None:
        continue
    root_labels[best_root].append((bestscore, lab))

label_to_roots = defaultdict(set)
for root, lst in root_labels.items():
    for _d, lb in lst:
        label_to_roots[lb].add(root)

nets = defaultdict(set)
merged_roots = set()
if GND_ROOT in root_pins:
    nets['GND'].update(root_pins[GND_ROOT])
    merged_roots.add(GND_ROOT)
for label, roots in label_to_roots.items():
    for r in roots:
        nets[label].update(root_pins.get(r, []))
        merged_roots.add(r)

nc_only = 0
gnd_float = 0
for root, pins in root_pins.items():
    if root in merged_roots:
        continue
    if len(pins) == 1:
        pin = pins[0]
        if pin in pin_texts:
            cx, cy = pin_texts[pin]
            near = False
            for (gx, gy) in gnd_syms:
                if (cx - gx) ** 2 + (cy - gy) ** 2 <= 14.0 ** 2:
                    near = True
                    break
            if near:
                nets['GND'].update(pins)
                gnd_float += 1
                continue
        nc_only += 1
        continue
    nets['N$' + str(abs(hash(root)) % 100000)].update(pins)
print('gnd float merged', gnd_float)

result = {k: sorted(v) for k, v in sorted(nets.items()) if v}
pins_total = sum(len(v) for v in result.values())
print('nets', len(result), 'pins', pins_total, 'named', sum(1 for k in result if not k.startswith('N$')))
print('attach modes', dict(attach_mode), 'nc pins', len(nc_pins), 'nc singletons dropped', nc_only)
print('NC pins', nc_pins)
print('forced', forced)
bad = [k for k, v in result.items() if len(v) == 1]
print('remaining singletons', bad)
json.dump(result, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('saved', OUT)
