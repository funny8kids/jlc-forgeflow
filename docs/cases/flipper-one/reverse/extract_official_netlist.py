# -*- coding: utf-8 -*-
"""从官方原理图 PDF 的矢量层还原网表。

思路：把文本（引脚标签 PI<位号><脚号>、网络名）与线段（LTCurve/LTLine）按坐标吸附成图，
连通分量即网络，落在分量附近的网络名文字给该网络命名。
"""
import io
import json
import re
from collections import defaultdict

from pdfminer.high_level import extract_pages
from pdfminer.layout import LTCurve, LTLine, LTTextContainer, LTChar, LTTextLine

PDF = r'H:\游戏\嘉立创\_reference\official-sch.pdf'
OUT = r'H:\游戏\嘉立创\_reference\official-netlist.json'
TOL = 2.0  # pt，端点吸附容差

DES = ['NUT1','NUT2','NUT3','NUT4','SH1','SH2','SH3','SH4','ZQ1','SW1','SW2','VT1','VT2','VT3','VT4','VD1','VD2','VD3','VD4','VD5','VD6','VD7','VD8','VD9','VD10','VD11','VD12','VD13','X1','X2','X3','U1','U2','U3','L1'] + ['C%d' % i for i in range(1, 30)] + ['R%d' % i for i in range(1, 50)]
DES.sort(key=len, reverse=True)


def split_pin(s):
    if not s.startswith('PI'):
        return None
    body = s[2:]
    for d in DES:
        if body.startswith(d):
            rest = body[len(d):]
            if rest.isdigit() and 1 <= len(rest) <= 3:
                return d + '.' + str(int(rest))
    return None

lines = []
texts = []  # (cx, cy, s)

WIRE_COLORS = None

def walk(el):
    if isinstance(el, (LTLine, LTCurve)):
        col = getattr(el, 'stroking_color', None)
        if isinstance(col, list):
            col = tuple(col)
        if col and abs(col[0]) < 0.1 and col[1] > 0.6 and col[2] < 0.1:
            return  # 绿色注释线
        try:
            pts = el.pts
        except Exception:
            pts = [(el.x0, el.y0), (el.x1, el.y1)]
        for a, b in zip(pts, pts[1:]):
            lines.append((a[0], a[1], b[0], b[1]))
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

print('lines', len(lines), 'texts', len(texts))


def key(x, y):
    return (round(x / TOL), round(y / TOL))


parent = {}


def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a


def union(a, b):
    ra, rb = find(a), find(b)
    if ra != rb:
        parent[rb] = ra


# 器件包围盒：同一 designator 的引脚文本位置的包围盒（外扩 2pt）
boxes = {}
pin_text_pts = []
for cx, cy, t in texts:
    pin = split_pin(t)
    if not pin:
        continue
    pin_text_pts.append((cx, cy))
    d = pin.split('.')[0]
    bx = boxes.setdefault(d, [cx, cy, cx, cy])
    bx[0] = min(bx[0], cx); bx[1] = min(bx[1], cy)
    bx[2] = max(bx[2], cx); bx[3] = max(bx[3], cy)
boxes = {d: (b[0]-2, b[1]-2, b[2]+2, b[3]+2) for d, b in boxes.items()}

def inside_single(x1, y1, x2, y2):
    def near_pin(x, y):
        for px, py in pin_text_pts:
            if (px - x) ** 2 + (py - y) ** 2 <= 6.8 ** 2:
                return True
        return False
    for (a, b, c, e) in boxes.values():
        if a <= x1 <= c and b <= y1 <= e and a <= x2 <= c and b <= y2 <= e:
            # 端点贴着引脚文本的是引入线，必须保留
            if near_pin(x1, y1) or near_pin(x2, y2):
                return False
            return True
    return False

lines = [ln for ln in lines if not inside_single(*ln)]

point_by_key = {}
for x1, y1, x2, y2 in lines:
    a, b = key(x1, y1), key(x2, y2)
    parent.setdefault(a, a)
    parent.setdefault(b, b)
    union(a, b)
    point_by_key.setdefault(a, (x1, y1))
    point_by_key.setdefault(b, (x2, y2))


def nearest_root_d(cx, cy, radius_cells=12):
    kx, ky = key(cx, cy)
    best = None
    bestd = 1e18
    for dx in range(-radius_cells, radius_cells + 1):
        for dy in range(-radius_cells, radius_cells + 1):
            k = (kx + dx, ky + dy)
            p = point_by_key.get(k)
            if not p:
                continue
            d = (p[0] - cx) ** 2 + (p[1] - cy) ** 2
            if d < bestd:
                bestd = d
                best = k
    if best is None:
        return None, None
    return find(best), bestd


def nearest_root(cx, cy, radius_cells=12):
    r, _ = nearest_root_d(cx, cy, radius_cells)
    return r

# 网络名候选（与官方网络命名一致的 token）
NET_RE = re.compile(r'^(?!PI|CO|NL)[A-Z][A-Z0-9_]{2,}$')
DES = ['NUT1','NUT2','NUT3','NUT4','SH1','SH2','SH3','SH4','ZQ1','SW1','SW2','VT1','VT2','VT3','VT4','VD1','VD2','VD3','VD4','VD5','VD6','VD7','VD8','VD9','VD10','VD11','VD12','VD13','X1','X2','X3','U1','U2','U3','L1'] + ['C%d' % i for i in range(1, 30)] + ['R%d' % i for i in range(1, 50)]
DES.sort(key=len, reverse=True)

def split_pin(s):
    if not s.startswith('PI'):
        return None
    body = s[2:]
    for d in DES:
        if body.startswith(d):
            rest = body[len(d):]
            if rest.isdigit() and 1 <= len(rest) <= 3:
                return d + '.' + str(int(rest))
    return None

comp_index = defaultdict(list)   # 连通分量根 -> [(cx, cy, s)]

# Altium PDF 把网络标签写成 NL<name，name 里的下划线又被编码成 0；
# 用已知网络名（pypdf 文本层）建反查表来还原。
KNOWN = ['CPU_RESET_L','MCU_RESET_L','BOOTSEL','DEBUG','GND','GND_COVER','VBUS_5V0','VCC_3V3','VCC3V3_CONTROL',
         'DVDD_1V1','VREG_AVDD','VREG_LX','VREG_FB','VREG_VIN','VREG_PGND','QSPI_IOVDD','XIN','XOUT','RUN','SWCLK','SWDIO',
         'MCU_SWCLK','MCU_SWDIO','MCU_SWD_SWCLK','MCU_SWD_SWDIO','MCU_UART_RX','MCU_UART_TX','MCU_GPIO40_ADC0','MCU_GPIO41_ADC1',
         'QSPI_SCLK','QSPI_SD0','QSPI_SD1','QSPI_SD2','QSPI_SD3','QSPI_SS0','USB_D_P','USB_D_N','USB_DP52','USB_DM51','USB_OTP_VDD',
         'UART0_TX','UART0_RX','UART1_TX','UART1_RX','UART0_TX_M0_DEBUG','UART0_RX_M0_DEBUG',
         'GPIO0_D2','GPIO0_D3','GPIO0_D2_DEBUG','GPIO0_D3_DEBUG','ADC_AVDD']
KNOWN += ['GPIO%d' % i for i in range(0, 60)]
KNOWN += ['GPIO%02d' % i for i in range(0, 48)]
DECODE = {'NL' + n.replace('_', '0'): n for n in KNOWN}


def decode_label(tok, names):
    if tok in DECODE:
        return DECODE[tok]
    if tok.startswith('NL'):
        body = tok[2:].replace('0', '_')
        if body in names:
            return body
        return None
    return None


NAME_SET = set(KNOWN)

# 两阶段挂接：先引脚（小半径真距离），再标签（只挂到最近的有引脚分量）
pin_items = []
label_items = []
for cx, cy, s in texts:
    if split_pin(s):
        pin_items.append((cx, cy, s))
    else:
        lab = decode_label(s, NAME_SET)
        if lab:
            label_items.append((cx, cy, lab))

raw_attach = []   # (designator, pin, root)
for cx, cy, s in pin_items:
    root, _d = nearest_root_d(cx, cy, radius_cells=8)
    if root is None:
        continue
    pin = split_pin(s)
    raw_attach.append((pin.split('.')[0], pin, root))

# 同一器件的两个引脚落到同一分量 = 小封装几何不可分 → 双双丢弃，保 IC/连接器可靠性
by_dev = defaultdict(list)
for dev, pin, root in raw_attach:
    by_dev[dev].append((pin, root))
drop = set()
for dev, lst in by_dev.items():
    roots = {r for _p, r in lst}
    if len(lst) >= 2 and len(roots) == 1 and dev[0] in 'RCL':
        for p, _r in lst:
            drop.add(p)

root_pins = defaultdict(list)
seen_pin = set()
for dev, pin, root in raw_attach:
    if pin in drop or pin in seen_pin:
        continue
    seen_pin.add(pin)
    root_pins[root].append(pin)

# 命名：把每个有引脚分量与「最近的标签文本」配对（比较到分量全部几何点的距离），
# 同名标签分量再合并成同一网络。
root_points = defaultdict(list)
for k, p in point_by_key.items():
    root_points[find(k)].append(p)

root_segs = defaultdict(list)
for x1, y1, x2, y2 in lines:
    root_segs[find(key(x1, y1))].append((x1, y1, x2, y2))


def pt_seg_dist(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    L2 = dx * dx + dy * dy
    if L2 <= 1e-9:
        return ((px - x1) ** 2 + (py - y1) ** 2) ** 0.5
    t = ((px - x1) * dx + (py - y1) * dy) / L2
    t = max(0.0, min(1.0, t))
    qx, qy = x1 + t * dx, y1 + t * dy
    return ((px - qx) ** 2 + (py - qy) ** 2) ** 0.5


def dist_root_to_pt(root, x, y):
    best = 1e18
    for px, py in root_points.get(root, []):
        d = (px - x) ** 2 + (py - y) ** 2
        if d < best:
            best = d
    best = best ** 0.5
    for (x1, y1, x2, y2) in root_segs.get(root, []):
        d = pt_seg_dist(x, y, x1, y1, x2, y2)
        if d < best:
            best = d
    return best

# 每个标签实例只命名「它最近的那一个分量」，杜绝一个标签被多个相邻段同时认领
root_best = {}   # root -> (dist, label)
for cx, cy, lab in label_items:
    best_root = None
    bestd = 20.0
    for root in root_pins.keys():
        d = dist_root_to_pt(root, cx, cy)
        if d < bestd:
            bestd = d
            best_root = root
    if best_root is None:
        continue
    cur = root_best.get(best_root)
    if cur is None or bestd < cur[0]:
        root_best[best_root] = (bestd, lab)
root_labels = {r: v[1] for r, v in root_best.items()}

label_to_roots = defaultdict(set)
for root, lb in root_labels.items():
    label_to_roots[lb].add(root)

nets = defaultdict(set)
merged_roots = set()
for label, roots in label_to_roots.items():
    for r in roots:
        nets[label].update(root_pins.get(r, []))
        merged_roots.add(r)

for root, pins in root_pins.items():
    if root in merged_roots:
        continue
    nets['N$' + str(abs(hash(root)) % 100000)].update(pins)

result = {k: sorted(v) for k, v in sorted(nets.items()) if v}
pins_total = sum(len(v) for v in result.values())
print('nets', len(result), 'pins', pins_total, 'named', sum(1 for k in result if not k.startswith('N$')))
for k in list(result)[:12]:
    print(k, '=', ','.join(result[k])[:120])
json.dump(result, io.open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('saved', OUT)
