"""Cache the public inputs. Coordinates are local metres, +x east, +z south."""

import hashlib
import json
from pathlib import Path

import osmium
import rasterio as rio
import requests
import shapely as shp
from rasterio import warp
from shapely import affinity

CACHE = Path(".cache")
OUT = Path("public/data")
LON, LAT = 127.02, 37.47
EAST, SOUTH = 88450, -110990
HALF = 9600
BOUNDS = (LON - HALF / EAST, LAT + HALF / SOUTH, LON + HALF / EAST, LAT - HALF / SOUTH)
SCENE = "S2C_52SCG_20260516_0_L2A"
PBF = CACHE / "Seoul.osm.pbf"
CACHE.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)


def download(url, dest):
    if not dest.exists():
        print("Fetching", url)
        tmp = dest.with_suffix(".tmp")
        with requests.get(url, stream=True, timeout=90) as response, tmp.open("wb") as target:
            response.raise_for_status()
            for chunk in response.iter_content(1024 * 1024):
                target.write(chunk)
        tmp.replace(dest)


def fetch():
    download("https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.pbf", PBF)
    for east in [126, 127]:
        name = f"Copernicus_DSM_COG_10_N37_00_E{east}_00_DEM"
        download(f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif", CACHE / f"{east}.tif")
    target = CACHE / f"{SCENE}.tif"
    outer = CACHE / "outer.tif"
    if target.exists() and outer.exists():
        return
    url = f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/52/S/CG/2026/5/{SCENE}/TCI.tif"
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3"), rio.open(url) as src:
        bounds = warp.transform_bounds("EPSG:4326", src.crs, 126.90, 37.37, 127.14, 37.57)
        win = src.window(*bounds).round_offsets().round_lengths()
        if not target.exists():
            save_raster(target, src.read(window=win), src.crs, src.window_transform(win))
        if not outer.exists():
            overview = src.read(out_shape=(3, 2745, 2745), resampling=warp.Resampling.bilinear)
            save_raster(outer, overview, src.crs, src.transform * rio.Affine.scale(4))


def save_raster(target, rgb, crs, transform):
    with rio.open(
        target,
        "w",
        driver="GTiff",
        width=rgb.shape[2],
        height=rgb.shape[1],
        count=3,
        dtype="uint8",
        crs=crs,
        transform=transform,
    ) as dst:
        dst.write(rgb)


def extract():
    """Persist only geometry and the tags used to build the viewer."""
    files = osmium.FileProcessor(str(PBF)).with_locations().with_areas()
    wkb = osmium.geom.WKBFactory()
    keys = (
        "name",
        "building",
        "height",
        "building:levels",
        "min_height",
        "building:min_level",
        "highway",
        "width",
        "lanes",
        "bridge",
        "oneway",
        "layer",
        "building:part",
        "addr:housenumber",
        "addr:street",
        "location",
        "water",
    )
    aoi = shp.box(*BOUNDS)
    with (CACHE / "objects.ndjson").open("w") as stream:
        for obj in files:
            t = obj.tags
            if obj.is_way():
                if (
                    "highway" not in t
                    or t.get("tunnel") in ("yes", "building_passage")
                    or t.get("area") == "yes"
                ):
                    continue
                kind, make = "road", wkb.create_linestring
            elif obj.is_area():
                if t.get("building") not in (None, "no") or "building:part" in t:
                    kind = "building"
                elif t.get("name") == "서초구" and t.get("boundary") == "administrative":
                    kind = "boundary"
                elif t.get("natural") == "water" or t.get("waterway") == "riverbank":
                    kind = "water"
                else:
                    continue
                make = wkb.create_multipolygon
            else:
                continue
            try:
                ll = shp.from_wkb(make(obj))
            except (RuntimeError, shp.errors.GEOSException):
                continue
            if not aoi.intersects(ll):
                continue
            xy = affinity.affine_transform(ll, [EAST, 0, 0, SOUTH, -LON * EAST, -LAT * SOUTH])
            if not xy.is_valid:
                xy = shp.make_valid(xy)
            tags = {k: v for k, v in t if k in keys}
            for part in shp.get_parts(xy):
                if not isinstance(part, (shp.Polygon, shp.LineString)):
                    continue
                stream.write(json.dumps([kind, tags, part.wkb_hex], ensure_ascii=False) + "\n")
    with osmium.io.Reader(str(PBF)) as reader:
        meta = {
            "date": reader.header().get("osmosis_replication_timestamp"),
            "sha256": hashlib.sha256(PBF.read_bytes()).hexdigest(),
        }
    (CACHE / "osm.json").write_text(json.dumps(meta))


def records():
    with (CACHE / "objects.ndjson").open() as f:
        for line in f:
            kind, tags, data = json.loads(line)
            yield kind, tags, shp.from_wkb(data)


if __name__ == "__main__":
    fetch()
    extract()
