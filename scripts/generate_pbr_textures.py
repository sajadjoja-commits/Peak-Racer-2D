#!/usr/bin/env python3
"""
Pre-bakes crisp 512x512 seamless PBR Albedo, Normal & Emission PNG textures
for Peak Racer 3D (Godot 4.3 Native) using Pillow + fast coherent value noise.
Zero runtime CPU lag on Android, 4x sharper surface detail!
"""
import math
import os
from pathlib import Path
from PIL import Image, ImageFilter

OUT = Path("godot-native/assets/textures")
OUT.mkdir(parents=True, exist_ok=True)


def hash2(ix: int, iy: int, seed: int) -> float:
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0x7FFFFFFF
    n = ((n >> 13) ^ n) * 1274126177
    n = (n >> 16) ^ n
    return (n & 0xFFFF) / 65535.0


def make_tile_noise(sz: int, grid: int, seed: int) -> list:
    """Fast seamless periodic value noise [0..1] on a sz x sz image."""
    vals = [[hash2(x, y, seed) for x in range(grid)] for y in range(grid)]
    out = [0.0] * (sz * sz)
    step = grid / float(sz)
    for y in range(sz):
        fy = y * step
        y0 = int(fy) % grid
        y1 = (y0 + 1) % grid
        ty = fy - int(fy)
        ty = ty * ty * (3.0 - 2.0 * ty)
        row0 = vals[y0]
        row1 = vals[y1]
        base = y * sz
        for x in range(sz):
            fx = x * step
            x0 = int(fx) % grid
            x1 = (x0 + 1) % grid
            tx = fx - int(fx)
            tx = tx * tx * (3.0 - 2.0 * tx)
            a = row0[x0] + (row0[x1] - row0[x0]) * tx
            b = row1[x0] + (row1[x1] - row1[x0]) * tx
            out[base + x] = a + (b - a) * ty
    return out


def make_fbm(sz: int, seed: int, octaves=((8, 0.50), (16, 0.28), (32, 0.14), (64, 0.08))) -> list:
    acc = [0.0] * (sz * sz)
    for idx, (g, w) in enumerate(octaves):
        n = make_tile_noise(sz, g, seed + idx * 97)
        for i in range(sz * sz):
            acc[i] += n[i] * w
    return acc


def save_normal_from_height(hbuf: list, sz: int, strength: float, path: Path) -> None:
    buf = bytearray(sz * sz * 3)
    for y in range(sz):
        ym = ((y - 1) % sz) * sz
        yp = ((y + 1) % sz) * sz
        yc = y * sz
        for x in range(sz):
            xm = (x - 1) % sz
            xp = (x + 1) % sz
            dx = (hbuf[yc + xm] - hbuf[yc + xp]) * strength
            dy = (hbuf[ym + x] - hbuf[yp + x]) * strength
            inv = 1.0 / math.sqrt(dx * dx + dy * dy + 1.0)
            nx, ny, nz = dx * inv, dy * inv, inv
            idx = (yc + x) * 3
            buf[idx] = max(0, min(255, int((nx * 0.5 + 0.5) * 255)))
            buf[idx + 1] = max(0, min(255, int((ny * 0.5 + 0.5) * 255)))
            buf[idx + 2] = max(0, min(255, int((nz * 0.5 + 0.5) * 255)))
    Image.frombytes("RGB", (sz, sz), bytes(buf)).save(path, optimize=True)


def clamp8(v: float) -> int:
    return 0 if v < 0.0 else (255 if v > 255.0 else int(v))


def lerp3(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def bake_road(name: str, base_c, track_c, edge_c, stripe_c, side_c, has_stripes: bool, seed: int, normal_str=2.6, cracked=False):
    sz = 512
    fbm = make_fbm(sz, seed)
    fine = make_tile_noise(sz, 128, seed + 501)
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)

    for y in range(sz):
        v = y / float(sz)  # across road width
        dc = abs(v - 0.5)
        rut = math.exp(-(((dc - 0.21) / 0.068) ** 2))
        edge_t = max(0.0, min(1.0, (dc - 0.38) / 0.11))
        yc = y * sz
        for x in range(sz):
            u = x / float(sz)
            i = yc + x
            n = fbm[i]
            g = (fine[i] - 0.5) * 0.18
            col = lerp3(base_c, track_c, rut * 0.62)
            col = lerp3(col, edge_c, edge_t * 0.80)
            mod = (n - 0.5) * 34.0 + g * 38.0
            r, gr, b = col[0] + mod, col[1] + mod, col[2] + mod
            hv = 0.52 + (n - 0.5) * 0.35 + g * 0.65 - rut * 0.12

            if cracked and abs(n - 0.5) < 0.022:
                # Cracked basalt glowing lava seam!
                r, gr, b = 245.0, 92.0, 18.0
                hv = 0.12

            if has_stripes:
                # Crisp white side highway lines + subtle wear
                if 0.398 < dc < 0.428:
                    w = 0.88 - n * 0.18
                    r, gr, b = lerp3((r, gr, b), side_c, w)
                    hv += 0.05
                # Dashed center racing lane stripe
                elif dc < 0.022 and u < 0.56:
                    w = 0.90 - n * 0.16
                    r, gr, b = lerp3((r, gr, b), stripe_c, w)
                    hv += 0.05

            idx = i * 3
            alb[idx] = clamp8(r)
            alb[idx + 1] = clamp8(gr)
            alb[idx + 2] = clamp8(b)
            hgt[i] = max(0.0, min(1.0, hv))

    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / f"{name}_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, normal_str, OUT / f"{name}_nrm.png")


def bake_cliff():
    sz = 512
    fbm = make_fbm(sz, 88)
    fine = make_tile_noise(sz, 128, 199)
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)
    for y in range(sz):
        vy = y / float(sz)
        yc = y * sz
        for x in range(sz):
            i = yc + x
            n = fbm[i]
            f = fine[i]
            strata = math.sin(vy * math.tau * 5.0 + n * 5.2) * 0.5 + 0.5
            crack = abs(n - 0.52)
            col = lerp3((58, 44, 34), (132, 102, 78), max(0.0, min(1.0, strata * 0.62 + n * 0.28 + (f - 0.5) * 0.20)))
            hv = strata * 0.45 + n * 0.40 + (f - 0.5) * 0.25
            if crack < 0.032:
                col = (col[0] * 0.48, col[1] * 0.48, col[2] * 0.50)
                hv *= 0.35
            # Natural overhanging lush turf cap at top edge
            cap = 0.065 + n * 0.045
            if vy < cap:
                t = max(0.0, min(1.0, (cap - vy) / 0.035))
                col = lerp3(col, (42, 105, 36), t)
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(col[0]), clamp8(col[1]), clamp8(col[2])
            hgt[i] = max(0.0, min(1.0, hv))
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "cliff_rock_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 3.6, OUT / "cliff_rock_nrm.png")


def bake_verge_grass():
    sz = 256
    fbm = make_fbm(sz, 301)
    fine = make_tile_noise(sz, 96, 309)
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)
    for i in range(sz * sz):
        n = fbm[i]
        f = fine[i]
        col = lerp3((28, 78, 26), (72, 134, 42), max(0.0, min(1.0, n * 0.72 + f * 0.28)))
        # Tiny sunlit wildflowers / clover flecks
        if f > 0.965 and n > 0.55:
            col = (242, 224, 118)
        idx = i * 3
        alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(col[0]), clamp8(col[1]), clamp8(col[2])
        hgt[i] = max(0.0, min(1.0, n * 0.55 + f * 0.45))
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "verge_grass_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 2.8, OUT / "verge_grass_nrm.png")


def bake_limestone():
    sz = 256
    fbm = make_fbm(sz, 419)
    alb = bytearray(sz * sz * 3)
    hgt = [0.7] * (sz * sz)
    for y in range(sz):
        row = y // 32
        mortar_y = (y % 32) <= 1
        yc = y * sz
        for x in range(sz):
            ox = (x + (row % 2) * 32) % sz
            mortar_x = (ox % 64) <= 1
            i = yc + x
            n = fbm[i]
            blk = (hash2(ox // 64, row, 73) - 0.5) * 28.0
            r = 202 + blk + (n - 0.5) * 26
            g = 166 + blk * 0.85 + (n - 0.5) * 22
            b = 112 + blk * 0.65 + (n - 0.5) * 18
            hv = 0.72 + (n - 0.5) * 0.22
            if mortar_x or mortar_y:
                r *= 0.60; g *= 0.60; b *= 0.62
                hv = 0.16
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(r), clamp8(g), clamp8(b)
            hgt[i] = max(0.0, min(1.0, hv))
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "limestone_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 2.6, OUT / "limestone_nrm.png")


def bake_wood():
    sz = 256
    fbm = make_fbm(sz, 521)
    alb = bytearray(sz * sz * 3)
    hgt = [0.6] * (sz * sz)
    for y in range(sz):
        plank = y // 42
        seam = (y % 42) <= 1
        yc = y * sz
        for x in range(sz):
            i = yc + x
            n = fbm[i]
            grain = math.sin((y * 0.42 + n * 9.5)) * 0.5 + 0.5
            pv = (hash2(plank, 3, 11) - 0.5) * 24.0
            col = lerp3((84 + pv, 50 + pv * 0.7, 25 + pv * 0.4), (146 + pv, 96 + pv * 0.7, 50 + pv * 0.4), grain)
            hv = 0.45 + grain * 0.35
            if seam:
                col = (col[0] * 0.42, col[1] * 0.42, col[2] * 0.42)
                hv = 0.08
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(col[0]), clamp8(col[1]), clamp8(col[2])
            hgt[i] = hv
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "wood_planks_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 2.8, OUT / "wood_planks_nrm.png")


def bake_tire_tread():
    sz = 256
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)
    for y in range(sz):
        yc = y * sz
        v = abs(y - 128.0) / 128.0  # 0 at tread crown, 1 at sidewall
        for x in range(sz):
            i = yc + x
            chev = int(x + abs(y - 128.0) * 1.05) % 24
            groove = (y % 28 < 4) or (abs(y - 128.0) < 5)
            lug = (chev < 13) and (not groove) and (v < 0.78)
            g = (hash2(x, y, 29) - 0.5) * 8.0
            if lug:
                c = 34 + g
                hv = 0.92
            elif v >= 0.78:
                rib = 1 if (x % 12 < 5) else 0
                c = 22 + rib * 5 + g
                hv = 0.52 + rib * 0.14
            else:
                c = 13 + g
                hv = 0.12
            idx = i * 3
            alb[idx] = clamp8(c)
            alb[idx + 1] = clamp8(c + 1)
            alb[idx + 2] = clamp8(c + 3)
            hgt[i] = hv
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "tire_tread_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 3.8, OUT / "tire_tread_nrm.png")


def bake_carbon():
    sz = 128
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)
    for y in range(sz):
        yc = y * sz
        for x in range(sz):
            i = yc + x
            phase = ((x // 4) + (y // 4)) % 4
            bright = 1.0 if phase < 2 else 0.48
            sheen = math.sin((x % 4) / 4.0 * math.pi) if phase < 2 else math.sin((y % 4) / 4.0 * math.pi)
            c = 18 + bright * 28 + sheen * 12
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(c), clamp8(c + 2), clamp8(c + 6)
            hgt[i] = 0.35 + bright * 0.40 + sheen * 0.15
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "carbon_fiber_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 2.2, OUT / "carbon_fiber_nrm.png")


def bake_garage_floor():
    sz = 512
    fbm = make_fbm(sz, 707)
    alb = bytearray(sz * sz * 3)
    hgt = [0.5] * (sz * sz)
    for y in range(sz):
        yc = y * sz
        seam_y = (y % 128) < 3
        for x in range(sz):
            i = yc + x
            seam_x = (x % 128) < 3
            n = fbm[i]
            col = lerp3((15, 20, 30), (28, 36, 50), n)
            hv = 0.55 + (n - 0.5) * 0.16
            if seam_x or seam_y:
                col = (8, 12, 18)
                hv = 0.15
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(col[0]), clamp8(col[1]), clamp8(col[2])
            hgt[i] = hv
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / "garage_floor_alb.png", optimize=True)
    save_normal_from_height(hgt, sz, 1.8, OUT / "garage_floor_nrm.png")


def bake_skyscraper(name: str, accent_rgb, warm_rgb, seed: int):
    sz = 256
    alb = bytearray(sz * sz * 3)
    emi = bytearray(sz * sz * 3)
    for y in range(sz):
        fl = y // 16
        wy = y % 16
        in_y = 3 <= wy <= 12
        yc = y * sz
        for x in range(sz):
            col_i = x // 16
            wx = x % 16
            in_x = 3 <= wx <= 12
            i = yc + x
            base = (16, 22, 36)
            em = (0, 0, 0)
            if in_x and in_y:
                r = hash2(col_i, fl, seed)
                if r > 0.34:
                    lit = accent_rgb if r > 0.82 else warm_rgb
                    # Interior gradient (brighter top ceiling light, dimmer bottom)
                    grad = 0.62 + 0.48 * (1.0 - (wy - 3) / 10.0)
                    bri = (0.55 + (r - 0.34) * 0.72) * grad
                    base = (lit[0] * 0.78, lit[1] * 0.78, lit[2] * 0.78)
                    em = (lit[0] * bri, lit[1] * bri, lit[2] * bri)
                else:
                    # Reflective dark glass pane
                    base = (24, 34, 54)
            idx = i * 3
            alb[idx], alb[idx + 1], alb[idx + 2] = clamp8(base[0]), clamp8(base[1]), clamp8(base[2])
            emi[idx], emi[idx + 1], emi[idx + 2] = clamp8(em[0]), clamp8(em[1]), clamp8(em[2])
    Image.frombytes("RGB", (sz, sz), bytes(alb)).save(OUT / f"{name}_alb.png", optimize=True)
    Image.frombytes("RGB", (sz, sz), bytes(emi)).save(OUT / f"{name}_emi.png", optimize=True)


if __name__ == "__main__":
    print("Baking 512px PBR textures...")
    bake_road("road_asphalt", (36, 40, 48), (24, 27, 34), (72, 62, 46), (250, 200, 38), (235, 240, 246), True, 11, 2.8)
    bake_road("road_sand", (190, 142, 78), (154, 108, 56), (218, 170, 96), (240, 200, 120), (220, 180, 110), False, 23, 3.0)
    bake_road("road_snow", (196, 214, 232), (118, 142, 168), (236, 245, 255), (220, 235, 250), (230, 242, 255), False, 37, 2.6)
    bake_road("road_night", (24, 28, 38), (16, 19, 28), (38, 42, 56), (56, 224, 255), (246, 78, 168), True, 53, 2.2)
    bake_road("road_basalt", (38, 32, 34), (26, 22, 24), (66, 40, 30), (255, 112, 26), (200, 80, 30), False, 71, 3.6, cracked=True)
    bake_cliff()
    bake_verge_grass()
    bake_limestone()
    bake_wood()
    bake_tire_tread()
    bake_carbon()
    bake_garage_floor()
    bake_skyscraper("sky_dubai", (255, 202, 66), (255, 226, 152), 901)
    bake_skyscraper("sky_tokyo", (52, 224, 255), (248, 112, 196), 907)
    print(f"Done! Baked {len(list(OUT.glob('*.png')))} crisp PBR PNG textures into {OUT}")
