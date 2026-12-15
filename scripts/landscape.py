"""Generate canopy samples and a ground-level occlusion raster from the packed geometry."""

import gzip
import json

import numpy as np
import shapely as shp
from build import compressed
from PIL import Image
from rasterio import Affine
from rasterio.features import rasterize
from scipy.ndimage import gaussian_filter, maximum_filter, zoom
from source import HALF, OUT, records


def path(values):
    return np.array(values).reshape(-1, 2) * 0.25


def polygon(rings):
    return shp.Polygon(path(rings[0]), [path(r) for r in rings[1:]])


def landscape():
    rng = np.random.default_rng(827)
    city = json.loads(gzip.decompress((OUT / "city.gz").read_bytes()))
    size = 4096
    unit = HALF * 2 / size
    transform = Affine(unit, 0, -HALF, 0, unit, -HALF)

    def mask(shapes):
        return rasterize(shapes, out_shape=(size, size), transform=transform, dtype="uint8")

    solid = mask((polygon(r), 1) for *_, r in city["buildings"])
    water = mask((polygon(r), 1) for r in city["water"])
    streams = mask(
        (p, 255) for k, t, p in records() if k == "water" and t.get("name") != "한강" and p.area > 450
    )
    compressed("streams.gz", streams.tobytes())
    water |= streams > 0
    road = mask(
        (shp.LineString(path(line)).buffer(w * 0.05 + 1.8, quad_segs=2), 1)
        for count, w, bridge, oneway, line in city["roads"]
        if w >= 36
    )
    blocked = maximum_filter(solid, 2) | road | water
    rgb = np.asarray(Image.open(OUT / "seoul.webp")).astype(np.float32)
    r, g, b = rgb.transpose(2, 0, 1)
    # Dense canopy in the foothills and sparse trees along streets.
    density = np.clip((g * 1.35 - r * 0.85 - b * 0.5 - 4) / 41, 0, 1) * 0.30
    density *= np.clip((160 - g) / 65, 0, 1)
    prob = zoom(density, 2, order=1)
    avenue = maximum_filter(road, 3)
    prob = np.maximum(prob, avenue * 0.11)
    zz, xx = np.ogrid[-HALF : HALF : complex(size), -HALF : HALF : complex(size)]
    prob *= np.clip(1.25 - (xx**2 + zz**2) / 80e6, 0.04, 1)
    trees = (rng.random(prob.shape) < prob) & (blocked == 0)
    rc = np.array(trees.nonzero()).T[:, ::-1]
    positions = (rc + rng.uniform(0.12, 0.88, size=rc.shape)) * unit - HALF
    compressed("canopy.gz", np.rint(positions * 3).astype("<i2").tobytes())
    print("Trees", len(rc))
    occlusion = (
        gaussian_filter(solid.astype(float), 1.5) * 0.54
        + gaussian_filter(solid.astype(float), 0.48) * 0.34
        + gaussian_filter(trees.astype(float), 0.85) * 0.47
    )
    Image.fromarray(np.rint(255 * (1 - np.clip(occlusion, 0, 0.85))).astype("uint8")).save(
        OUT / "ao.webp", quality=85
    )


if __name__ == "__main__":
    landscape()
