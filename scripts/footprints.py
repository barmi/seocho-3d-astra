"""Fill gaps in OSM with East Asian building footprints from an Overture release."""

import functools
import gzip
import math
from collections import defaultdict

import mapbox_vector_tile as mvt
import pmtiles.reader as pm
import requests
import shapely as shp
from requests.adapters import HTTPAdapter
from shapely import affinity
from source import CACHE, EAST, LAT, LON, SOUTH, records
from urllib3.util.retry import Retry

RELEASE = "2026-11-18.0"
URL = f"https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/{RELEASE}/buildings.pmtiles"
session = requests.Session()
session.mount("https://", HTTPAdapter(max_retries=Retry(total=4, backoff_factor=1)))
tiles = CACHE / RELEASE
tiles.mkdir(exist_ok=True)


@functools.lru_cache(maxsize=12)
def read_range(offset, length):
    response = session.get(URL, headers={"Range": f"bytes={offset}-{offset + length - 1}"}, timeout=45)
    response.raise_for_status()
    if len(response.content) != length:
        raise ValueError("PMTiles server must support range requests")
    return response.content


def east(x):
    return (x / 16384 * 360 - 180 - LON) * EAST


def south(y):
    return (math.degrees(math.atan(math.sinh(math.pi * (1 - y / 8192)))) - LAT) * SOUTH


def supplement():
    region = next(p for k, t, p in records() if k == "boundary").buffer(1800)
    area = region.union(shp.box(-5750, -7200, 4400, -2600))
    archive = pm.Reader(read_range)
    pieces = defaultdict(list)
    for x in range(13965, 13980):
        for y in range(6341, 6359):
            x0, x1, z0, z1 = east(x), east(x + 1), south(y), south(y + 1)
            if not area.intersects(shp.box(x0, z0, x1, z1)):
                continue
            path = tiles / f"{x}-{y}.pbf.gz"
            if not path.exists():
                path.write_bytes(archive.get(14, x, y) or b"")
            if not path.stat().st_size:
                continue
            layer = mvt.decode(
                gzip.decompress(path.read_bytes()), default_options={"y_coord_down": True}
            ).get("building")
            if not layer:
                continue
            size = layer["extent"]
            for feature in layer["features"]:
                props = feature["properties"]
                if props.get("@geometry_source") != "doi:10.5281/zenodo.8174931":
                    continue
                p = shp.geometry.shape(feature["geometry"])
                p = affinity.affine_transform(p, [(x1 - x0) / size, 0, 0, (z1 - z0) / size, x0, z0])
                if area.intersects(p):
                    pieces[props["id"]].append(p if p.is_valid else p.buffer(0))
            print(path.name, len(pieces))
    with (CACHE / "east-asia.wkb").open("w") as out:
        for parts in pieces.values():
            p = parts[0] if len(parts) == 1 else shp.union_all(parts)
            for part in shp.get_parts(p):
                if part.area > 18 and isinstance(part, shp.Polygon):
                    out.write(part.wkb_hex + "\n")


if __name__ == "__main__":
    supplement()
