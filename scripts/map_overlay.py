"""Build a north-up vector map in the same metre grid as the Three.js scene."""

import gzip
import json
import re

import osmium
import shapely as shp
from source import EAST, LAT, LON, OUT, PBF, SOUTH, records

EXTENT = shp.box(-7800, -9300, 9400, 8100)
CLASSES = {
    "motorway": 3,
    "trunk": 3,
    "primary": 3,
    "secondary": 2,
    "tertiary": 1,
    "unclassified": 1,
    "residential": 0,
    "living_street": 0,
    "service": 0,
}


def xy(node):
    return round((node.lon - LON) * EAST), round((node.lat - LAT) * SOUTH)


def path(line):
    return [round(n) for pt in line.coords for n in pt]


def green_and_stations():
    places, green = {}, []
    tags = osmium.filter.TagFilter(
        ("railway", "station"),
        ("natural", "peak"),
        ("leisure", "park"),
        ("landuse", "forest"),
        ("natural", "wood"),
    )
    for obj in osmium.FileProcessor(str(PBF)).with_locations().with_filter(tags):
        name = obj.tags.get("name:ko") or obj.tags.get("name", "")
        if obj.is_node() and name:
            x, z = xy(obj.location)
            if not EXTENT.contains(shp.Point(x, z)):
                continue
            if obj.tags.get("railway") == "station":
                name = re.split(r"\s*[(（]", name)[0]
                if name and not name.endswith("역"):
                    name += "역"
                places.setdefault(name, [x, z, name, 1])
            elif obj.tags.get("natural") == "peak":
                places.setdefault(name, [x, z, name, 0])
        elif obj.is_way() and obj.is_closed() and len(obj.nodes) >= 4:
            if obj.tags.get("railway") or not all(
                n.location.valid() for n in obj.nodes
            ):
                continue
            area = shp.Polygon([xy(n.location) for n in obj.nodes])
            if area.area < 2200 or not EXTENT.intersects(area):
                continue
            green.append(path(area.simplify(6).exterior))
            if name and obj.tags.get("leisure") and area.area > 52000:
                x, z = area.representative_point().coords[0]
                places.setdefault(name, [round(x), round(z), name, 0])
    return green, list(places.values())


def build():
    green, places = green_and_stations()
    roads, water = [], []
    for k, tags, shape in records():
        if k == "building" or not EXTENT.intersects(shape):
            continue
        name = tags.get("name", "")
        if k == "water" and name != "한강" and shape.area > 400:
            water.append(path(shape.simplify(3).exterior))
        if k != "road" or shape.length < 3:
            continue
        kind = tags["highway"]
        level = 1 if kind.endswith("_link") else CLASSES.get(kind)
        if level is not None:
            roads.append([level, name, path(shape.simplify(1.6))])
    city = json.loads(gzip.decompress((OUT / "city.gz").read_bytes()))
    river = [[[round(n / 4) for n in r] for r in poly] for poly in city["water"]]
    data = {
        "roads": sorted(roads),
        "green": green,
        "water": water,
        "river": river,
        "places": places,
    }
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
    (OUT / "map.gz").write_bytes(gzip.compress(raw, 9, mtime=0))
    print({k: len(v) for k, v in data.items()})


if __name__ == "__main__":
    build()
