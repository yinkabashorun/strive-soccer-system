# A real soccer ball (truncated icosahedron) drawn as SVG: black pentagons, white
# hexagons, curved seams, soft sphere shading. ball_svg(cx, cy, R) returns the markup.
import math, itertools
import numpy as np

def _rot(axis, ang):
    axis = np.asarray(axis, float); axis /= np.linalg.norm(axis)
    a, (x, y, z) = ang, axis
    c, s, C = math.cos(a), math.sin(a), 1 - math.cos(a)
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, c+y*y*C, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, c+z*z*C]])

def _faces():
    p = (1 + 5 ** 0.5) / 2
    V = []
    for a, b in itertools.product((-1, 1), repeat=2):
        V += [(0, a, b*p), (a, b*p, 0), (a*p, 0, b)]
    V = np.array(V, float)
    E = [(i, j) for i in range(12) for j in range(i+1, 12) if abs(np.linalg.norm(V[i]-V[j]) - 2) < 1e-6]
    nb = {i: [j for a, b in E for j in ((b,) if a == i else (a,) if b == i else ())] for i in range(12)}
    T = [(i, j, k) for i, j, k in itertools.combinations(range(12), 3) if j in nb[i] and k in nb[i] and k in nb[j]]
    pt = lambda a, b: V[a] + (V[b] - V[a]) / 3
    def order(pts):
        c = pts.mean(0); n = c / np.linalg.norm(c)
        u = pts[0] - c; u -= n * u.dot(n); u /= np.linalg.norm(u); w = np.cross(n, u)
        return sorted(pts, key=lambda q: math.atan2((q - c).dot(w), (q - c).dot(u)))
    pent = [order(np.array([pt(i, j) for j in nb[i]])) for i in range(12)]
    hexa = [order(np.array([pt(i, j), pt(j, i), pt(j, k), pt(k, j), pt(k, i), pt(i, k)])) for i, j, k in T]
    return pent, hexa

def ball_svg(cx, cy, R, uid="sb"):
    pent, hexa = _faces()
    # turn the ball so one pentagon faces us, then tilt it a little so it reads as a sphere
    top = np.mean(pent[0], 0); top /= np.linalg.norm(top)
    ax = np.cross(top, [0, 0, 1]); ang = math.acos(np.clip(top[2], -1, 1))
    M = _rot([1, -0.6, 0], 0.32) @ _rot([0, 0, 1], 0.25) @ (_rot(ax, ang) if np.linalg.norm(ax) > 1e-9 else np.eye(3))
    def path(poly):
        pts = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            for t in np.linspace(0, 1, 12, endpoint=False):
                q = M @ (a + (b - a) * t); q /= np.linalg.norm(q)
                x, y, z = q
                if z < 0:  # behind the ball: pin to the outline
                    r = math.hypot(x, y) or 1; x, y = x / r, y / r
                pts.append((cx + R * x, cy - R * y))
        return "M" + " L".join(f"{x:.2f} {y:.2f}" for x, y in pts) + "Z"
    def facing(poly):
        c = M @ np.mean(poly, 0); return c[2] / np.linalg.norm(c) > -0.25
    out = [f'<defs><clipPath id="{uid}c"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath>'
           f'<radialGradient id="{uid}s" gradientUnits="userSpaceOnUse" cx="{cx-R*.38}" cy="{cy-R*.42}" r="{R*1.55}">'
           f'<stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".55" stop-color="#000" stop-opacity=".08"/>'
           f'<stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>'
           f'<radialGradient id="{uid}h" gradientUnits="userSpaceOnUse" cx="{cx-R*.35}" cy="{cy-R*.4}" r="{R*.45}">'
           f'<stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>',
           f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#f6f4ee"/>', f'<g clip-path="url(#{uid}c)">']
    for poly in hexa:
        if facing(poly): out.append(f'<path d="{path(poly)}" fill="#f6f4ee" stroke="#2a2a2a" stroke-width="{R*0.022:.2f}" stroke-linejoin="round"/>')
    for poly in pent:
        if facing(poly): out.append(f'<path d="{path(poly)}" fill="#141414" stroke="#141414" stroke-width="{R*0.022:.2f}" stroke-linejoin="round"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#{uid}s)"/><circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#{uid}h)"/></g>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#1a1a1a" stroke-width="{R*0.02:.2f}"/>')
    return "".join(out)
