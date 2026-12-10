#!/usr/bin/env python3
# Toca do Coelho — gera as prévias dos 5 mapas a partir dos dados REAIS do jogo.
# Lê maps.json (exportado de server/maps.js) e desenha cada mapa visto de cima:
# fundo fixo, chão, lava, buracos, plataformas, paredes do labirinto, pedras,
# cenouras, toca e ponto de início. Não inventa nada: tudo vem do maps.js.
import json, sys, os, textwrap
from PIL import Image, ImageDraw, ImageFont

SRC = os.path.join(os.path.dirname(__file__), "maps.json")
OUT = os.path.join(os.path.dirname(__file__), "..", "previews")
W, H = 920, 1120
MAP_TOP, MAP_LEFT, MAP_SIZE = 170, 60, 800
SCALE = MAP_SIZE / 19.0

def font(size, bold=False):
    for path in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
                 "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def X(x): return MAP_LEFT + (x + 9.5) * SCALE
def Z(z): return MAP_TOP + (z + 9.5) * SCALE

def draw_carrot(d, cx, cy, s=1.0):
    # cenoura: triângulo laranja + folhas verdes
    d.polygon([(cx, cy + 16*s), (cx - 11*s, cy - 6*s), (cx + 11*s, cy - 6*s)], fill="#ff7b00", outline="#c25e00")
    d.line([(cx, cy - 6*s), (cx - 8*s, cy - 18*s)], fill="#2d9d5f", width=4)
    d.line([(cx, cy - 6*s), (cx, cy - 20*s)], fill="#2d9d5f", width=4)
    d.line([(cx, cy - 6*s), (cx + 8*s, cy - 18*s)], fill="#2d9d5f", width=4)

def draw_hole(d, cx, cy, r=26):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill="#3a2415", outline="#8b5a2b", width=5)
    d.ellipse([cx - r + 9, cy - r + 9, cx + r - 9, cy + r - 9], fill="#120a05")

def render(m):
    img = Image.new("RGB", (W, H), m["background"])
    d = ImageDraw.Draw(img)
    f_title, f_sub, f_small, f_label = font(44, True), font(24), font(20), font(22, True)
    d.text((MAP_LEFT, 28), f"MAPA {m['id']} — {m['name']}", font=f_title, fill="white")
    d.text((MAP_LEFT, 88), m["subtitle"], font=f_sub, fill="#ffe9a8")
    d.text((MAP_LEFT, 122), "Fundo fixo — só os coelhos se movem", font=f_small, fill="#dddddd")
    # chão
    d.rectangle([MAP_LEFT, MAP_TOP, MAP_LEFT + MAP_SIZE, MAP_TOP + MAP_SIZE], fill=m["floorColor"], outline="white", width=3)
    # lava
    for lv in m.get("lava", []):
        x0, y0 = X(lv["x"]), Z(lv["z"])
        x1, y1 = X(lv["x"] + lv["w"]), Z(lv["z"] + lv["d"])
        d.rectangle([x0, y0, x1, y1], fill="#ff4500", outline="#ffcc00", width=3)
        d.text((x0 + 8, y0 + 8), "LAVA — queima!", font=f_label, fill="#ffe600")
        for gx in range(int(x0) + 30, int(x1) - 10, 46):
            for gy in range(int(y0) + 30, int(y1) - 10, 46):
                d.ellipse([gx, gy, gx + 12, gy + 12], fill="#ffd23e")
    # buracos
    for p in m.get("pits", []):
        x0, y0 = X(p["x"]), Z(p["z"])
        x1, y1 = X(p["x"] + p["w"]), Z(p["z"] + p["d"])
        d.rectangle([x0, y0, x1, y1], fill="#0a0a0a", outline="#555555", width=2)
        d.text((x0 + 8, y0 + 8), "BURACO", font=f_label, fill="#bbbbbb")
    # plataformas
    for pl in m.get("platforms", []):
        x0, y0 = X(pl["x"] - pl["w"] / 2), Z(pl["z"] - pl["d"] / 2)
        x1, y1 = X(pl["x"] + pl["w"] / 2), Z(pl["z"] + pl["d"] / 2)
        d.rectangle([x0, y0, x1, y1], fill="#b08954", outline="#6b4423", width=3)
        d.text((x0 + 8, y0 + 8), f"alt. {pl['top']}", font=f_label, fill="#3a2415")
    # paredes do labirinto
    for wl in m.get("walls", []):
        x0, y0 = X(wl["x"]), Z(wl["z"])
        x1, y1 = X(wl["x"] + wl["w"]), Z(wl["z"] + wl["d"])
        d.rectangle([x0, y0, x1, y1], fill="#1b5e20", outline="#0d3311", width=2)
    # obstáculos (pedras / crateras)
    for ob in m.get("obstacles", []):
        cx, cy, r = X(ob["x"]), Z(ob["z"]), ob["r"] * SCALE
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill="#8d99ae", outline="#5a6472", width=3)
    # cenouras
    for c in m.get("carrots", []):
        draw_carrot(d, X(c["x"]), Z(c["z"]))
        d.text((X(c["x"]) + 14, Z(c["z"]) - 10), "+1", font=f_label, fill="white")
    # toca
    h = m["hole"]
    draw_hole(d, X(h["x"]), Z(h["z"]))
    d.text((X(h["x"]) + 30, Z(h["z"]) - 12), "TOCA", font=f_label, fill="#ffe9a8")
    # início
    sx, sy = X(m["spawn"]["x"]), Z(m["spawn"]["z"])
    d.ellipse([sx - 16, sy - 16, sx + 16, sy + 16], fill="white", outline="#3a86ff", width=3)
    d.text((sx + 20, sy - 10), "INÍCIO", font=f_label, fill="white")
    # rodapé: como passar + posições (com quebra de linha para não cortar)
    y = MAP_TOP + MAP_SIZE + 18
    d.text((MAP_LEFT, y), f"Toca: ({h['x']}, {h['z']})" + (f" no alto (alt. {h['y']})" if h["y"] else " no chão"), font=f_small, fill="white")
    d.text((MAP_LEFT, y + 28), f"Cenouras: " + ", ".join(f"({c['x']}, {c['z']})" for c in m["carrots"]), font=f_small, fill="white")
    tip_lines = textwrap.wrap("Como passar: " + m["tip"], width=78)
    for i, line in enumerate(tip_lines[:2]):
        d.text((MAP_LEFT, y + 56 + i * 28), line, font=f_small, fill="#ffe9a8")
    return img

def main():
    with open(SRC, encoding="utf-8") as fh:
        maps = json.load(fh)
    os.makedirs(OUT, exist_ok=True)
    for m in maps:
        img = render(m)
        path = os.path.join(OUT, f"mapa-{m['id']}-{m['name'].lower().replace(' ', '-').replace('ã', 'a').replace('ç', 'c')}.png")
        img.save(path)
        print("salvo:", path)

if __name__ == "__main__":
    main()
