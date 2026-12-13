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
TOL = 1.2  # pt，端点吸附容差

lines = []
texts = []  # (cx, cy, s)

def walk(el):
    if isinstance(el, (LTLine, LTCurve)):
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


point_by_key = {}
for x1, y1, x2, y2 in lines:
    a, b = key(x1, y1), key(x2, y2)
    parent.setdefault(a, a)
    parent.setdefault(b, b)
    union(a, b)
    point_by_key.setdefault(a, (x1, y1))
    point_by_key.setdefault(b, (x2, y2))


def nearest_root(cx, cy, radius_cells=12):
    kx, ky = key(cx, cy)
    best = None
    bestd = 1e9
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
        return None
    return find(best)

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

for cx, cy, s in texts:
    root = nearest_root(cx, cy)
    if root is None:
        continue
    comp_index[root].append((cx, cy, s))

# 第一遍：每个分量收集引脚；同名网络标签跨分量合并
root_pins = {}
root_labels = defaultdict(set)
for root, items in comp_index.items():
    pins = []
    for cx, cy, s in items:
        pin = split_pin(s)
        if pin:
            pins.append(pin)
            continue
        lab = decode_label(s, NAME_SET)
        if lab:
            root_labels[root].add(lab)
    if pins:
        root_pins[root] = pins

label_to_roots = defaultdict(set)
for root, labels in root_labels.items():
    for lb in labels:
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
