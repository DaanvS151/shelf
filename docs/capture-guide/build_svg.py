"""Generates the bookcase illustration used in index.html (static SVG, no runtime script)."""
import random

random.seed(7)
W, H = 720, 470
units = [(40, 210), (262, 210), (484, 210)]  # x, width
top, row_h, rows = 30, 58, 7
board = 6
spine_cols = ["#7a1f22", "#1f3b5a", "#2f5d3a", "#c9a227", "#5b3a29", "#d9d2c3", "#8b4a2b", "#3d3a5c", "#b84a3a", "#264d4d"]
split = {(0, 0), (0, 1), (0, 2), (1, 0), (2, 0), (2, 2)}  # (unit, row) cubbies split in two
hl = (1, 2)  # A-2-3
out = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-labelledby="svgt"><title id="svgt">Bookcase A drawn as a grid of compartments, each labelled A-unit-row, with A-2-3 highlighted</title>']
out.append(f'<rect x="28" y="18" width="{W-56}" height="{top+rows*row_h-6}" rx="4" fill="#15181c"/>')
for u, (ux, uw) in enumerate(units):
    for r in range(rows):
        y = top + r * row_h
        cells = [(ux, uw)] if (u, r) not in split else [(ux, uw / 2 - 3), (ux + uw / 2 + 3, uw / 2 - 3)]
        for ci, (cx, cw) in enumerate(cells):
            out.append(f'<rect x="{cx:.0f}" y="{y}" width="{cw:.0f}" height="{row_h-board}" fill="#22272d"/>')
            # spines
            x = cx + 6
            limit = cx + cw - 6 - random.randint(0, 40)
            flat = random.random() < 0.35
            if flat:
                sy = y + row_h - board - 4
                for _ in range(random.randint(3, 6)):
                    th = random.randint(5, 8)
                    ww = random.randint(int(cw * 0.35), int(cw * 0.5))
                    out.append(f'<rect x="{x:.0f}" y="{sy-th}" width="{ww}" height="{th-1}" fill="{random.choice(spine_cols)}"/>')
                    sy -= th
                x += cw * 0.55
            while x < limit:
                sw = random.randint(5, 11)
                sh = random.randint(int((row_h - board) * 0.55), row_h - board - 6)
                out.append(f'<rect x="{x:.0f}" y="{y+row_h-board-sh}" width="{sw}" height="{sh}" fill="{random.choice(spine_cols)}"/>')
                x += sw + 1
            label = f"A-{u+1}-{r+1}" + (("a", "b")[ci] if len(cells) > 1 else "")
            out.append(f'<text x="{cx+5:.0f}" y="{y+13}" class="lab">{label}</text>')
    for r in range(rows + 1):
        out.append(f'<rect x="{ux-3}" y="{top + r*row_h - board}" width="{uw+6}" height="{board}" fill="#0b0c0e"/>')
hx, hw = units[hl[0]]
hy = top + hl[1] * row_h
out.append(f'<rect x="{hx-2}" y="{hy-2}" width="{hw+4}" height="{row_h-board+4}" fill="none" stroke="#e8483f" stroke-width="4" rx="3"/>')
out.append(f'<text x="{W/2:.0f}" y="{H-14}" text-anchor="middle" class="cap">A-2-3 = bookcase A, unit 2 from the left, row 3 from the top</text>')
out.append("</svg>")
open("bookcase.svg", "w").write("\n".join(out))
print(len("\n".join(out)), "bytes")
