"""Intersect the public OSV-5M coordinate sample with the district. No imagery or tokens in this index."""

import json
from pathlib import Path

import osmium
import requests
import shapely as shp
from source import EAST, LAT, LON, PBF, SOUTH, records

INDEX = "giahuy4205/osv5m-geographic-index"


def sample(boundary):
    x0, z0, x1, z1 = boundary.bounds
    west, east = LON + x0 / EAST, LON + x1 / EAST
    north, south = LAT + z0 / SOUTH, LAT + z1 / SOUTH
    found = {}
    for split in ("train", "test"):
        params = {
            "dataset": INDEX,
            "config": "default",
            "split": split,
            "where": f'"lat" >= {south} AND "lat" <= {north} AND "lon" >= {west} AND "lon" <= {east}',
            "length": 100,
            "offset": 0,
        }
        while True:
            r = requests.get(
                "https://datasets-server.huggingface.co/filter",
                params=params,
                timeout=45,
            )
            r.raise_for_status()
            data = r.json()
            if data["partial"]:
                raise ValueError("Incomplete geographic index")
            for entry in data["rows"]:
                row = entry["row"]
                x, z = (row["lon"] - LON) * EAST, (row["lat"] - LAT) * SOUTH
                if boundary.contains(shp.Point(x, z)):
                    found[str(row["osv_id"])] = [round(x), round(z)]
            params["offset"] += len(data["rows"])
            if params["offset"] >= data["num_rows_total"]:
                break
            if not data["rows"]:
                raise ValueError("Missing coordinate rows")
    return found


def linked(boundary):
    # OSM link locations describe mapped features, not necessarily the camera.
    ids = set()
    anchors = {}
    count = 0
    for obj in osmium.FileProcessor(str(PBF)).with_locations():
        if not (obj.is_node() or obj.is_way()):
            continue
        tags = [t.v for t in obj.tags if "mapillary" in t.k and t.v.isdigit()]
        if not tags:
            continue
        loc = obj.location if obj.is_node() else obj.nodes[0].location
        if loc.valid() and boundary.contains(
            shp.Point((loc.lon - LON) * EAST, (loc.lat - LAT) * SOUTH)
        ):
            count += 1
            ids.update(tags)
            if obj.is_node() and (obj.tags.get("shop") or obj.tags.get("amenity")):
                for photo in tags:
                    anchors.setdefault(photo, []).append([obj.id, loc.lon, loc.lat])
    return count, ids, anchors


if __name__ == "__main__":
    boundary = next(p for kind, _, p in records() if kind == "boundary")
    shp.prepare(boundary)
    photos = sample(boundary)
    if not photos:
        raise ValueError("No photographs in sample")
    count, links, anchors = linked(boundary)
    Path("scripts/street-anchors.json").write_text(
        json.dumps(
            {k: v for k, v in anchors.items() if k in photos}, sort_keys=True, indent=2
        )
        + "\n"
    )
    print(
        "OSV-5M",
        len(photos),
        "OSM objects",
        count,
        "linked IDs",
        len(links),
        "overlap",
        len(links & photos.keys()),
    )
    Path("src/streetSample.json").write_text(
        json.dumps(photos, sort_keys=True, indent=2) + "\n"
    )
