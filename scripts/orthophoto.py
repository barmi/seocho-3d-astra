"""Prepare north-up building roof patches in the local map grid."""

import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import rasterio as rio
import requests
from PIL import Image
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject, transform_bounds
from scipy.ndimage import map_coordinates
from shapely import Polygon, box
from source import EAST, LAT, LON, OUT, SOUTH

# Four corners on each visible plane, in the local ground grid and image pixels.
# Omit the far ends, parapets, the main tower and vertical faces.
WINGS = [
    (
        [[-1364, -2456], [-1339, -2465], [-1321.5, -2414.5], [-1340, -2400]],
        [[410, 511], [527, 515], [485, 565], [311, 581]],
    ),
    (
        [[-1263, -2499], [-1235, -2510], [-1216, -2446], [-1242, -2447]],
        [[1035, 516], [1156, 515], [1250, 588], [1066, 566]],
    ),
]


def project(ground, pixels, x, z):
    """Solve eight projective coefficients for one roof plane."""
    matrix, rhs = [], []
    for (u, v), (a, b) in zip(ground, pixels):
        matrix.extend(
            [[u, v, 1, 0, 0, 0, -u * a, -v * a], [0, 0, 0, u, v, 1, -u * b, -v * b]]
        )
        rhs.extend([a, b])
    m = np.linalg.solve(matrix, rhs)
    q = m[6] * x + m[7] * z + 1
    return (m[0] * x + m[1] * z + m[2]) / q, (m[3] * x + m[4] * z + m[5]) / q


def local_polygon(rings):
    paths = [np.array(r).reshape(-1, 2) / 4 for r in rings]
    return Polygon(paths[0], paths[1:])


def court(footprints):
    path = Path(".cache/court.jpg")
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        r = requests.get(
            "https://upload.wikimedia.org/wikipedia/commons/c/c0/Supreme_Court_of_Korea_%282020%29.jpg",
            headers={
                "User-Agent": "Seocho3D/1.0 (https://github.com/barmi/seocho-3d-astra)"
            },
            timeout=35,
        )
        r.raise_for_status()
        path.write_bytes(r.content)
    if (
        hashlib.sha256(path.read_bytes()).hexdigest()
        != "3a8d2be0e9cdd173af8d1337e42b514fea749999dcb1e9127bd1fd42cfe32cda"
    ):
        raise ValueError("Recheck source license and control points")
    pixels = np.asarray(Image.open(path).convert("RGB"))
    u, v, span, n = -1410, -2600, 256, 1024
    # Output grid spacing is 25 cm. Native resolution varies with viewing angle.
    rgba = np.zeros((n, n, 4), dtype=np.uint8)
    mapped = []
    for corners, photo in WINGS:
        p = Polygon(corners)
        key, outline = max(footprints, key=lambda item: p.intersection(item[1]).area)
        clip = p.intersection(outline)
        if clip.area < p.area * 0.72:
            raise ValueError("Roof no longer aligns with control points")
        mask = rasterize(
            [(clip, 1)],
            out_shape=(n, n),
            transform=rio.Affine(span / n, 0, u, 0, span / n, v),
        )
        j, i = np.nonzero(mask)
        a, b = project(
            corners, photo, u + (i + 0.5) * span / n, v + (j + 0.5) * span / n
        )
        for c in range(3):
            rgba[j, i, c] = map_coordinates(pixels[:, :, c], [b, a], order=1)
        rgba[j, i, 3] = 255
        mapped.append(key)
        print("Planar roof patch", key, round(clip.area), "m2")
    return [("roof-court", u, v, span, rgba, mapped)]


def ortho(path, footprints):
    """Warp only tiles that intersect both the source and a flat roof."""
    with rio.open(path) as src:
        if not src.crs or src.count < 3 or src.dtypes[0:3] != ("uint8",) * 3:
            raise ValueError("Expected an RGB byte GeoTIFF with embedded CRS")
        west, south, east, north = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
        data_area = box(
            (west - LON) * EAST,
            (north - LAT) * SOUTH,
            (east - LON) * EAST,
            (south - LAT) * SOUTH,
        )
        groups = {}
        span, n = 256, 1024
        for key, p in footprints:
            if not p.intersects(data_area):
                continue
            x, y, a, b = p.bounds
            for i in range(math.floor(x / span), math.floor(a / span) + 1):
                for j in range(math.floor(y / span), math.floor(b / span) + 1):
                    groups.setdefault((i * span, j * span), []).append((key, p))
        for (x, y), items in groups.items():
            affine = rio.Affine(
                span / n / EAST, 0, LON + x / EAST, 0, span / n / SOUTH, LAT + y / SOUTH
            )
            out = np.zeros((4, n, n), dtype="uint8")
            for c in range(3):
                reproject(
                    rio.band(src, c + 1),
                    out[c],
                    dst_crs="EPSG:4326",
                    dst_transform=affine,
                    resampling=Resampling.bilinear,
                )
            roof_ids = rasterize(
                [(p, i + 1) for i, (_, p) in enumerate(items)],
                out_shape=(n, n),
                transform=rio.Affine(span / n, 0, x, 0, span / n, y),
            )
            valid = (roof_ids > 0) & np.any(out[:3] > 0, axis=0)
            if not valid.any():
                continue
            out[:3, ~valid] = 0
            out[3, valid] = 255
            keys = [items[k - 1][0] for k in np.unique(roof_ids[valid])]
            yield (f"roof-{x}-{y}", x, y, span, out.transpose(1, 2, 0), keys)


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--geotiff", type=Path)
    args.add_argument("--output", type=Path, default=OUT)
    options = args.parse_args()
    target = options.output
    target.mkdir(parents=True, exist_ok=True)
    with gzip.open(OUT / "city.gz", "rt") as f:
        buildings = json.load(f)["buildings"]
    footprints = []
    for kind, h, base, floors, rings, *roof in buildings:
        if (
            kind >= 4
            or base
            or roof in ([2], [3])
            or (kind == 2 and floors >= 9 and len(rings[0]) == 8)
        ):
            continue
        if not options.geotiff and not (
            -1430 < rings[0][0] / 4 < -1170 and -2610 < rings[0][1] / 4 < -2330
        ):
            continue
        p = local_polygon(rings)
        if p.is_valid:
            footprints.append((",".join(map(str, rings[0][:4])), p))
    records = (
        ortho(options.geotiff, footprints) if options.geotiff else court(footprints)
    )
    index = {}
    for name, x, y, span, rgba, keys in records:
        Image.fromarray(rgba).save(target / (name + ".webp"), quality=92)
        index[name] = [x, y, span, keys]
    if not index:
        raise ValueError("No flat roofs in the supplied coverage")
    payload = json.dumps(index, separators=(",", ":")).encode()
    (target / "roof-index.gz").write_bytes(gzip.compress(payload, mtime=0))
    print(len(index), "tiles")


if __name__ == "__main__":
    main()
