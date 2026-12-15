"""Compile compact viewer data. Run from the repository root after source & footprints."""

import collections
import gzip
import json
import random
import re
from itertools import chain

import numpy as np
import rasterio as rio
import shapely as shp
from footprints import RELEASE
from PIL import Image
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject
from register import match, underground
from scipy.ndimage import distance_transform_edt, gaussian_filter, grey_opening
from shapely.geometry.polygon import orient
from source import CACHE, EAST, HALF, LAT, LON, OUT, SCENE, SOUTH, download, records

BOX = shp.box(-HALF, -HALF, HALF, HALF)
RNG = random.Random(31)


def compressed(name, data):
    (OUT / name).write_bytes(gzip.compress(data, 9, mtime=0))


def han_river():
    # The Seoul extract truncates the downstream half of this multipolygon.
    path = CACHE / "river.json"
    download("https://api.openstreetmap.org/api/0.6/relation/152336/full.json", path)
    objects = json.loads(path.read_text())["elements"]
    nodes = {
        o["id"]: ((o["lon"] - LON) * EAST, (o["lat"] - LAT) * SOUTH) for o in objects if o["type"] == "node"
    }
    ways = {o["id"]: shp.LineString([nodes[n] for n in o["nodes"]]) for o in objects if o["type"] == "way"}
    members = next(o["members"] for o in objects if o["type"] == "relation" and o["id"] == 152336)

    def rings(role):
        lines = [ways[m["ref"]] for m in members if m["role"] == role]
        return shp.union_all(shp.get_parts(shp.polygonize(lines)))

    river = rings("outer").difference(rings("inner")).intersection(BOX)
    assert river.contains(shp.Point(-2100, -5000))
    return river


def warp(paths, n, radius, channels=1):
    dst = np.full((channels, n, n), np.nan, np.float32)
    transform = rio.transform.from_bounds(
        LON - radius / EAST, LAT + radius / SOUTH, LON + radius / EAST, LAT - radius / SOUTH, n, n
    )
    for path in paths:
        with rio.open(path) as src:
            reproject(
                rio.band(src, list(range(1, channels + 1))),
                dst,
                dst_crs="EPSG:4326",
                dst_transform=transform,
                init_dest_nodata=False,
                resampling=Resampling.bilinear,
            )
    assert np.isfinite(dst).all(), "Missing raster pixels"
    return dst.transpose(1, 2, 0) if channels > 1 else dst[0]


def terrain(river):
    heights = [CACHE / "126.tif", CACHE / "127.tif"]
    # Account for the half-pixel margin when sampling vertices.
    dsm = warp(heights, 769, HALF + 12.5)
    m = rasterize([river], dsm.shape, transform=rio.Affine(25, 0, -HALF - 12.5, 0, 25, -HALF - 12.5))
    dist = distance_transform_edt(1 - m) * 25
    # Suppress DSM spikes from apartment towers while retaining mountain ridges.
    ground = gaussian_filter(grey_opening(dsm, size=7), 1.2)
    ground = np.maximum(ground, 9)
    ground = np.minimum(ground, 7 + dist * 0.115)
    ground = np.where(m, 1.5, ground)
    ground = gaussian_filter(ground, 0.65)
    compressed("terrain.gz", np.rint(ground * 10).astype("<u2").tobytes())
    horizon = warp(heights, 641, 32050)
    compressed("horizon.gz", np.rint(gaussian_filter(horizon, 0.9).clip(min=0) * 10).astype("<u2").tobytes())
    rgb = warp([CACHE / f"{SCENE}.tif"], 2048, HALF, 3)
    Image.fromarray(rgb.clip(0, 255).astype("uint8")).save(OUT / "seoul.webp", quality=94)
    print("Altitude", ground.min(), ground.max())
    outer = CACHE / "outer.tif"
    distant = warp([outer], 1536, 22400, 3)
    Image.fromarray(distant.clip(0, 255).astype("uint8")).save(OUT / "region.webp", quality=88)


def number(t, name, default=0):
    match = re.match(r"\d+(?:\.\d+)?", t.get(name, ""))
    return float(match[0]) if match else default


def dimensions(t, p):
    area = p.area
    name = t.get("name", "")
    use = t.get("building", "yes")
    levels, h = number(t, "building:levels"), number(t, "height")
    source = "height" if h else "levels" if levels else "inferred"
    apartment = use in ("apartments", "dormitory") or "아파트" in name
    business = use in ("office", "commercial", "officetel", "hotel", "retail") or "타워" in name
    floor = 2.98 if apartment else 3.95 if business else 3.3
    if not h and not levels:
        if apartment and area > 180:
            levels = RNG.choice([12, 15, 15, 18, 22, 24]) if area > 370 else RNG.randint(5, 10)
        elif use in ("school", "university", "hospital"):
            levels = RNG.randint(4, 6)
        elif use in ("greenhouse", "industrial", "roof", "warehouse", "shelter") or area < 45:
            levels = 1
        elif business:
            levels = RNG.randint(5, 10) if area > 320 else RNG.randint(3, 6)
        elif area > 2500:
            levels = RNG.randint(3, 6)
        elif area > 500:
            levels = RNG.randint(5, 9)
        else:
            levels = RNG.randint(2, 4) if area < 140 else RNG.randint(3, 6)
    h = min(h or (levels * floor + 0.65), 560)
    base = number(t, "min_height", number(t, "building:min_level") * floor)
    style = 1 if apartment else (2 if h >= 42 or (business and h > 24) else 0)
    if use in ("industrial", "warehouse", "greenhouse", "roof") or area > 6000 and h < 18:
        style = 3
    if name == "예술의전당 음악당":
        h, style = 22, 3
    if name == "오페라하우스":
        h, style = 27, 4
    if name == "교보타워":
        style = 5
    if name == "GT타워":
        style = 15
    if name in ("삼성전자 서초사옥", "삼성물산 서초사옥"):
        style = 16
    return [style, round(h * 10), round(min(base, h - 0.1) * 10), max(1, round(levels or h / floor))], source


def coords(line, closed=False):
    points = np.asarray(line.coords)
    if closed:
        points = points[:-1]
    return np.rint(points.ravel() * 4).astype(int).tolist()


def polygon(p):
    p = orient(p, sign=1)
    return [
        coords(p.exterior, True),
        *[coords(hole, True) for hole in p.interiors if shp.Polygon(hole).area > 10],
    ]


def road(t, p):
    typ = t["highway"]
    defaults = {
        "motorway": 4,
        "trunk": 4,
        "primary": 4,
        "secondary": 3,
        "tertiary": 2,
        "residential": 1,
        "unclassified": 2,
        "living_street": 1,
        "busway": 1,
        "service": 1,
        "pedestrian": 1,
        "cycleway": 1,
        "footway": 1,
    }
    if typ not in defaults and not typ.endswith("_link"):
        return
    bridge = t.get("bridge", "no") != "no"
    small = typ in ("footway", "cycleway", "pedestrian")
    if small and not bridge and not (-6000 < p.centroid.y < -4000):
        return
    lanes = min(10, max(1, int(number(t, "lanes", defaults.get(typ, 1)))))
    width = min(45, number(t, "width", 2.5 if small else 4 if typ == "service" else lanes * 3.25 + 1.3))
    layer = int(number(t, "layer", 1)) if bridge else 0
    if t.get("name") == "잠수교":
        layer, width, lanes = 4, 17, 2
    elif t.get("name") in ("반포대로", "녹사평대로") and bridge and p.length > 400:
        layer, width = 5, 13
    return [lanes, round(width * 10), layer, int(t.get("oneway") == "yes"), coords(p.simplify(0.55))]


def build():
    river = han_river()
    objects = list(records())
    boundary = next(p for k, t, p in objects if k == "boundary")
    region = boundary.buffer(2400).union(shp.box(-6600, -7750, 5500, -2500))
    shp.prepare(region)
    shp.prepare(boundary)
    shp.prepare(river)
    water = [river]
    roads, primary, overlays = [], [], []
    excluded = 0
    for k, t, p in objects:
        if not region.intersects(p):
            continue
        if k == "building" and p.area > 12 and p.within(BOX):
            if underground(t):
                excluded += 1
                continue
            if "building:part" in t:
                overlays.append((t, p))
            elif number(t, "height") > 25 or region.contains(p.centroid):
                primary.append((t, p))
        if k == "road":
            for seg in shp.get_parts(p.intersection(BOX)):
                if seg.length > 1:
                    item = road(t, seg)
                    if item:
                        roads.append(item)
        if k == "water" and t.get("name") == "한강":
            water.append(p.intersection(BOX))
    # Remove outline buildings where there are detailed 3D parts.
    parts = shp.STRtree([p for t, p in overlays])
    primary = [
        (t, p)
        for t, p in primary
        if not any(p.intersection(parts.geometries[i]).area > 0.40 * p.area for i in parts.query(p))
    ]
    index = shp.STRtree([p for _, p in primary + overlays])
    supplement = []
    with (CACHE / "east-asia.wkb").open() as src:
        for line in src:
            p = shp.from_wkb(line.strip())
            if not region.contains(p.centroid) or river.contains(p.centroid):
                continue
            if p.area > 4200 or any(
                p.intersection(index.geometries[i]).area > 0.1 * p.area for i in index.query(p)
            ):
                continue
            supplement.append(({}, p))
    stats = collections.Counter()
    buildings = []
    roof_stats = collections.Counter()
    items = list(chain(primary, overlays, supplement))
    matches, registry = match(items, boundary)
    for i, (t, p) in enumerate(items):
        simplified = p.simplify(0.48 if t else 0.8)
        if simplified.is_empty or simplified.area < 12:
            continue
        dims, source = dimensions(t, p)
        roof = 0
        if i in matches:
            height, floors, use, roof = matches[i]
            roof_stats[("unknown", "flat", "pitched", "tiled", "mixed")[roof]] += 1
            tags = dict(t, **{"building:levels": str(floors)})
            if height:
                tags["height"] = str(height)
            if use == "업무시설":
                tags["building"] = "office"
            elif use == "공동주택" and floors >= 7:
                tags["building"] = "apartments"
            dims, source = dimensions(tags, p)
            if height:
                source = "registryHeight"
            elif source == "levels":
                source = "registryLevels"
        buildings.append([*dims, polygon(simplified)] + ([roof] if roof else []))
        if boundary.contains(p.centroid):
            stats[source] += 1
            if not t:
                stats["eastAsia"] += 1
    context = {
        "osm": json.loads((CACHE / "osm.json").read_text()),
        "overture": RELEASE,
        "sentinel": SCENE,
        "district": dict(stats),
        "register": registry,
        "registerRoofs": dict(roof_stats),
        "undergroundExcluded": excluded,
        "buildings": len(buildings),
        "roads": len(roads),
    }
    data = {
        "buildings": buildings,
        "roads": roads,
        "boundary": coords(boundary.exterior),
        "water": [polygon(p.simplify(1.2)) for p in shp.get_parts(shp.union_all(water)) if p.area > 1000],
    }
    print(context)
    (OUT / "sources.json").write_text(json.dumps(context, indent=2) + "\n")
    compressed("city.gz", json.dumps(data, separators=(",", ":")).encode())
    terrain(shp.union_all(water))


if __name__ == "__main__":
    build()
