"""Select repeatable window panels, then match each one to a visible wall."""

import argparse
import gzip
import hashlib
import json
import math
from collections import Counter
from itertools import combinations
from pathlib import Path

import cv2 as cv
import numpy as np
import requests
from shapely import LineString, Point, Polygon, STRtree
from source import CACHE, EAST, LAT, LON, OUT, SOUTH
from street_cameras import reviewed

ARCHIVE = "https://huggingface.co/datasets/osv5m/osv5m/resolve/cff33609b56b54d8743b7ee7a416eb8433e9a681/images/"


def local(lon, lat):
    return ((lon - LON) * EAST, (lat - LAT) * SOUTH)


def photos(manifest):
    # Read the exact JPEG ranges at the same fixed revision as street-facades.mjs.
    locations = json.loads(Path("src/streetSample.json").read_text())
    entries = json.loads(Path("scripts/osv-photos.json").read_text())
    for key, entry in entries.items():
        file = CACHE / f"osv-{key}.jpg"
        if not file.exists():
            offset = entry["start"]
            end = offset + entry["size"] - 1
            with requests.get(
                ARCHIVE + entry["archive"],
                headers={"Range": f"bytes={offset}-{end}"},
                stream=True,
                timeout=40,
            ) as response:
                if (
                    response.status_code != 206
                    or len(response.content) != entry["size"]
                ):
                    raise ValueError("Missing image range for " + key)
                if hashlib.sha256(response.content).hexdigest() != entry["sha256"]:
                    raise ValueError("Image changed for " + key)
                file.write_bytes(response.content)
        yield key, file, locations[key], entry
    for page_id, file, camera in reviewed():
        yield (
            "wc" + page_id,
            file,
            local(camera["longitude"], camera["latitude"]),
            camera,
        )
    if manifest:
        for key, entry in json.loads(manifest.read_text()).items():
            if not key.isdigit() or key in entries:
                raise ValueError("Expected a new Mapillary photo ID")
            yield (
                key,
                manifest.parent / entry["file"],
                local(entry["longitude"], entry["latitude"]),
                entry,
            )


# A candidate must contain two similar storeys with several near-horizontal
# edges and little vegetation. Avoid the street and ground-floor sign band.
def detect(image):
    h, w = image.shape[:2]
    gray = cv.cvtColor(image, cv.COLOR_BGR2GRAY)
    lines = cv.createLineSegmentDetector().detect(gray)[0]
    if lines is None:
        return
    spans = []
    for ((x, y, X, Y),) in lines:
        if X < x:
            x, y, X, Y = X, Y, x, y
        if (
            (X - x) < 0.065 * w
            or min(y, Y) < 0.032 * h
            or max(y, Y) > 0.45 * h
            or abs(Y - y) > (X - x) * 0.27
        ):
            continue
        slope = float((Y - y) / (X - x))
        spans.append([float(x), float(X), slope, float(y - x * slope)])
    best = None

    def at(l, x):
        return l[2] * x + l[3]

    # Limit pair enumeration on very busy facades.
    spans.sort(key=lambda line: line[1] - line[0], reverse=True)
    spans = spans[:120]
    for a, b in combinations(spans, 2):
        if abs(a[2] - b[2]) > 0.11:
            continue
        left = max(a[0], b[0], w * 0.07)
        right = min(a[1], b[1], w * 0.93)
        if right - left < w * 0.071:
            continue
        centre = (left + right) / 2
        if abs(centre / w - 0.5) > 0.27:
            continue
        if at(a, centre) > at(b, centre):
            a, b = b, a
        top, base = at(a, centre), at(b, centre)
        height = base - top
        if not 0.12 * h <= height <= 0.32 * h:
            continue
        edges = [
            at(l, centre)
            for l in spans
            if l[0] < centre - 0.17 * (right - left)
            and l[1] > centre + 0.17 * (right - left)
            and top + 6 < at(l, centre) < base - 6
            and abs(l[2] - a[2]) < 0.13
        ]
        if len(edges) < 3:
            continue
        quad = np.array(
            [
                [left, at(a, left)],
                [right, at(a, right)],
                [right, at(b, right)],
                [left, at(b, left)],
            ],
            np.float32,
        )

        def rectify(pts):
            return cv.warpPerspective(
                image,
                cv.getPerspectiveTransform(
                    pts, np.float32([[0, 0], [95, 0], [95, 127], [0, 127]])
                ),
                (96, 128),
            )

        tile = rectify(quad)
        q = cv.cvtColor(tile, cv.COLOR_BGR2GRAY).astype(float)
        profile = q.mean(axis=1)
        contrast = np.percentile(profile, 90) - np.percentile(profile, 10)
        if contrast < 9:
            continue
        hsv = cv.cvtColor(tile, cv.COLOR_BGR2HSV)
        green = np.mean((hsv[:, :, 0] > 26) & (hsv[:, :, 0] < 78) & (hsv[:, :, 1] > 60))
        if green > 0.10:
            continue
        strength = np.std(profile) / (q.std() + 1)
        if strength < 0.46:
            continue
        if min(profile[:64].std(), profile[64:].std()) < 1:
            continue
        repeat = np.corrcoef(profile[:64], profile[64:])[0, 1]
        if repeat <= 0.52:
            continue
        score = strength * repeat * math.sqrt(height * (right - left)) * (1 - green * 4)
        if not best or score > best[0]:
            best = (score, quad, float(np.clip(100 / q.mean(), 0.8, 1.85)))
    return best


class Facades:
    def __init__(self, buildings):
        self.records = []
        self.shapes = []
        for b in buildings:
            rings = [np.array(r).reshape(-1, 2) / 4 for r in b[4]]
            polygon = Polygon(rings[0], rings[1:])
            if polygon.is_valid and not b[2]:
                self.shapes.append(polygon)
                self.records.append(b)
        self.index = STRtree(self.shapes)

    def first_wall(self, camera, aim):
        start = Point(camera)
        ray = LineString([camera, aim])
        hits = []
        for i in self.index.query(ray, predicate="intersects"):
            polygon = self.shapes[i]
            if polygon.covers(start):
                return None
            hit = ray.intersection(polygon.boundary)
            if hit.is_empty:
                continue
            d = start.distance(hit)
            point = ray.interpolate(d)
            vertices = list(polygon.exterior.coords)
            for j in range(len(vertices) - 1):
                a, b = vertices[j : j + 2]
                if LineString([a, b]).distance(point) < 0.01:
                    hits.append((d, int(i), j))
        hits.sort()
        if not hits or not 3 < hits[0][0] < 85:
            return None
        if len(hits) > 1 and hits[1][0] - hits[0][0] < 0.25:
            return None
        return hits[0][1:]

    def match(self, camera, quad, width, meta, anchors):
        # POIs are independent OSM objects mentioning the same image ID.
        # Otherwise require a calibrated perspective camera. Test three rays
        # across the panel, not just the centre of the full photograph.
        targets = [local(lon, lat) for _, lon, lat in anchors]
        if len(set(targets)) >= 2:
            choices = [
                set(self.index.query(Point(p), predicate="within")) for p in targets
            ]
            shared = set.intersection(*choices)
            if len(shared) != 1:
                return None
            expected = next(iter(shared))
        else:
            expected = None
            if "heading" not in meta or "hfov" not in meta:
                return None
            angle = meta["heading"]
            if not 0 <= angle < 360 or not 20 < meta["hfov"] < 130:
                return None
            focal = width / 2 / math.tan(math.radians(meta["hfov"]) / 2)
            targets = []
            for x in np.linspace(quad[:, 0].min(), quad[:, 0].max(), 3):
                yaw = math.radians(angle) + math.atan((x - width / 2) / focal)
                targets.append(
                    (camera[0] + 90 * math.sin(yaw), camera[1] - 90 * math.cos(yaw))
                )
        hits = {self.first_wall(camera, p) for p in targets}
        if len(hits) != 1 or None in hits:
            return None
        i, edge = hits.pop()
        if expected is not None and i != expected:
            return None
        record = self.records[i]
        if record[0] not in (0, 1, 2, 3, 5) or record[3] < 2:
            return None
        a, b = list(self.shapes[i].exterior.coords)[edge : edge + 2]
        dx, dz = b[0] - a[0], b[1] - a[1]
        if math.hypot(dx, dz) < 5:
            return None
        # Looking north, increasing world X must move right in the photo.
        right = dx * (camera[1] - a[1]) + dz * (a[0] - camera[0])
        key = ",".join(map(str, record[4][0][:4]))
        return key, edge, 1 if right > 0 else -1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--photos",
        type=Path,
        help="Additional licensed Mapillary frames with heading and horizontal field of view",
    )
    args = parser.parse_args()
    with gzip.open(OUT / "city.gz", "rt") as f:
        city = json.load(f)
    scene = Facades(city["buildings"])
    anchors = json.loads(Path("scripts/street-anchors.json").read_text())
    selected = {}
    report = {}
    for key, path, camera, meta in photos(args.photos):
        content = path.read_bytes()
        sha = hashlib.sha256(content).hexdigest()
        if sha != meta.get("sha256", sha):
            raise ValueError("Unexpected JPEG checksum " + key)
        image = cv.imdecode(np.frombuffer(content, np.uint8), cv.IMREAD_COLOR)
        if image is None:
            raise ValueError("Unreadable photo " + key)
        w = image.shape[1]
        # Bound processing time for high-resolution uploads.
        ratio = min(1, 900 / w)
        scaled = cv.resize(image, None, fx=ratio, fy=ratio, interpolation=cv.INTER_AREA)
        candidate = detect(scaled)
        if candidate is None:
            report[key] = "no-repeat"
            continue
        score, quad, gain = candidate
        match = scene.match(camera, quad, scaled.shape[1], meta, anchors.get(key, []))
        if not match or not meta.get("author"):
            report[key] = "no-safe-match"
            continue
        building, edge, direction = match
        face = building, edge
        if face in selected:
            previous, old = selected[face]
            if previous >= score:
                report[key] = "lower-score"
                continue
            report[old["id"]] = "lower-score"
        report[key] = "selected"
        name = "street-" + key if key.startswith("wc") else "osv-" + key
        if path != CACHE / (name + ".jpg"):
            (CACHE / (name + ".jpg")).write_bytes(content)
        selected[face] = (
            score,
            {
                "id": key,
                "author": meta["author"],
                "building": building,
                "edge": edge,
                "direction": direction,
                "panel": {
                    "name": name,
                    "sha": sha,
                    "reference": [scaled.shape[1], scaled.shape[0]],
                    "points": quad.astype(float).round(2).tolist(),
                    "gain": round(gain, 3),
                },
            },
        )
    # Keep existing OSV panels first to preserve their slot numbers.
    data = [
        v
        for _, v in sorted(
            selected.values(),
            key=lambda pair: (pair[1]["id"].startswith("wc"), -pair[0]),
        )
    ]
    (CACHE / "auto-fronts.json").write_text(
        json.dumps({"selected": data, "report": report}, indent=2) + "\n"
    )
    print("Street photos", dict(Counter(report.values())))
    if not data:
        raise ValueError("No valid panels. Keeping existing atlas.")


if __name__ == "__main__":
    main()
