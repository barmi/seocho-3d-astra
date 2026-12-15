"""Find geotagged Commons photographs, then import reviewed originals for offline use."""

import argparse
import gzip
import hashlib
import html
import json
import math
import re
import subprocess
import time
from datetime import datetime
from fractions import Fraction
from pathlib import Path

import numpy as np
import requests
from PIL import Image
from pygeomag import GeoMag, calculate_decimal_year
from shapely import Point, Polygon
from source import CACHE, EAST, LAT, LON, OUT, SOUTH

ROOT = CACHE / "cameras"
REVIEW = Path("scripts/street-views.json")
API = "https://commons.wikimedia.org/w/api.php"
AGENT = "Seocho3D/1.0 (https://github.com/barmi/seocho-3d-astra)"
SITES = [
    (37.4979, 127.0276),
    (37.4935, 127.014),
    (37.4918, 127.0075),
    (37.4784, 127.011),
    (37.5047, 127.0047),
    (37.512, 126.995),
    (37.484, 127.034),
    (37.470, 127.038),
    (37.485, 126.982),
    (37.482, 126.997),
    (37.509, 127.020),
    (37.515, 127.02),
    (37.503, 127.024),
    (37.498, 126.99),
    (37.477, 126.982),
    (37.457, 127.058),
    (37.469, 127.005),
    (37.464, 127.026),
    (37.4855, 127.020),
    (37.505, 127.013),
    (37.446, 127.069),
    (37.465, 127.084),
]


def district():
    with gzip.open(OUT / "city.gz") as f:
        return Polygon(np.array(json.load(f)["boundary"]).reshape(-1, 2) / 4)


def pose(metadata, width, height):
    """Use the displayed aspect ratio (imageinfo already applies EXIF rotation)."""
    ref = metadata["GPSImgDirectionRef"]
    angle = float(Fraction(str(metadata["GPSImgDirection"])))
    focal = float(metadata["FocalLengthIn35mmFilm"])
    if (
        ref not in ("T", "M")
        or not 0 <= angle < 360
        or not 0 < focal < 1000
        or min(width, height) <= 0
    ):
        raise ValueError("Missing camera calibration")
    lat, lon = float(metadata["GPSLatitude"]), float(metadata["GPSLongitude"])
    stamp = datetime.strptime(metadata["DateTimeOriginal"][:10], "%Y:%m:%d")
    correction = 0
    if ref == "M":
        year = calculate_decimal_year(stamp)
        if not 2010 <= year < 2030:
            raise ValueError("Outside WMM validity")
        correction = (
            GeoMag(base_year=year).calculate(glat=lat, glon=lon, alt=0, time=year).d
        )
    # 35 mm equivalent specifies the diagonal. A portrait image has a smaller HFOV.
    sensor_width = math.hypot(36, 24) * width / math.hypot(width, height)
    fov = math.degrees(2 * math.atan(sensor_width / (2 * focal)))
    if not 20 < fov < 130:
        raise ValueError("Unsupported field of view")
    return {
        "latitude": round(lat, 7),
        "longitude": round(lon, 7),
        "date": stamp.date().isoformat(),
        "ref": ref,
        "declination": round(correction, 3),
        "heading": round((angle + correction) % 360, 2) % 360,
        "focal35": focal,
        "hfov": round(fov, 2),
    }


def position(camera, boundary):
    x = (camera["longitude"] - LON) * EAST
    z = (camera["latitude"] - LAT) * SOUTH
    if not boundary.contains(Point(x, z)):
        raise ValueError("Outside Seocho")
    return {**camera, "x": round(x, 1), "z": round(z, 1)}


def original_pose(file, boundary):
    # Verify the original EXIF instead of trusting coordinates edited on a wiki page.
    with Image.open(file) as image:
        exif = image.getexif()
        gps = exif.get_ifd(34853)
        info = exif.get_ifd(34665)
        width, height = image.size
        if exif.get(274) in (5, 6, 7, 8):
            width, height = height, width

    def degrees(dms, ref):
        d, m, s = map(float, dms)
        return (d + m / 60 + s / 3600) * (-1 if ref in ("W", "S") else 1)

    camera = pose(
        {
            "GPSLatitude": degrees(gps[2], gps[1]),
            "GPSLongitude": degrees(gps[4], gps[3]),
            "GPSImgDirectionRef": gps[16],
            "GPSImgDirection": gps[17],
            "DateTimeOriginal": info[36867],
            "FocalLengthIn35mmFilm": info[41989],
        },
        width,
        height,
    )
    return position(camera, boundary)


def candidate(page, boundary):
    b = page["imageinfo"][0]
    meta = {row["name"]: row["value"] for row in b["metadata"]}
    camera = pose(meta, b["width"], b["height"])
    tags = {k: v["value"] for k, v in b["extmetadata"].items()}
    if not re.fullmatch(r"CC (BY|BY-SA) (3|4)\.0|CC0", tags["LicenseShortName"]):
        raise ValueError("Unsupported license")
    url = b["url"].split("?")[0]
    if not url.startswith(
        "https://upload.wikimedia.org/wikipedia/commons/"
    ) or not url.lower().endswith((".jpg", ".jpeg")):
        raise ValueError("Expected a Commons JPEG")
    artist = html.unescape(re.sub(r"<[^>]*>", "", tags["Artist"])).strip()
    return {
        **position(camera, boundary),
        "author": artist,
        "license": tags["LicenseShortName"],
        "url": url,
        "sha1": b["sha1"],
        "title": page["title"],
    }


def download(url, params=None):
    for retry in range(4):
        time.sleep(2 if params else 4)
        response = requests.get(
            url, params=params, headers={"User-Agent": AGENT}, timeout=50
        )
        if response.status_code == 429 or response.status_code >= 500:
            time.sleep(
                max(15 * (retry + 1), int(response.headers.get("Retry-After", "60")))
            )
            continue
        response.raise_for_status()
        if not params:
            return response.content
        doc = response.json()
        if "error" not in doc:
            return doc.get("query", {}).get("pages", {})
        if doc["error"]["code"] not in ("cirrussearch-too-busy-error", "maxlag"):
            raise ValueError(doc["error"]["code"])
        time.sleep(5 * (retry + 1))
    raise RuntimeError("Commons request failed. Retry after the service cooldown.")


def survey():
    common = {
        "action": "query",
        "format": "json",
        "prop": "imageinfo",
        "iiprop": "url|size|sha1|metadata|extmetadata|user",
        "iiextmetadatafilter": "GPSLatitude|GPSLongitude|LicenseShortName|Artist|LicenseUrl",
    }
    pages = {}
    for lat, lon in SITES:
        pages.update(
            download(
                API,
                {
                    **common,
                    "generator": "geosearch",
                    "ggscoord": f"{lat}|{lon}",
                    "ggsradius": 1600,
                    "ggsnamespace": 6,
                    "ggslimit": 50,
                    "ggsprimary": "primary",
                },
            )
        )
    # Two Yangjae file titles on Commons use the spelling "Comunity".
    pages.update(
        download(
            API,
            {
                **common,
                "generator": "search",
                "gsrsearch": '"Comunity Service Center" "20140613"',
                "gsrnamespace": 6,
                "gsrlimit": 50,
            },
        )
    )
    found = {}
    boundary = district()
    for key, page in pages.items():
        try:
            found[key] = candidate(page, boundary)
        except (KeyError, ValueError, TypeError, ZeroDivisionError):
            continue
    save(ROOT / "candidates.json", found)
    print(
        len(pages),
        "unique files,",
        len(found),
        "candidates. Review contents before import.",
    )


def reviewed():
    ROOT.mkdir(exist_ok=True)
    boundary = district()
    for key, item in json.loads(REVIEW.read_text()).items():
        if not key.isdigit() or not item["url"].startswith(
            "https://upload.wikimedia.org/wikipedia/commons/"
        ):
            raise ValueError("Expected a Commons page ID and original upload")
        file = ROOT / (key + ".jpg")
        raw = file.read_bytes() if file.exists() else download(item["url"])
        if hashlib.sha1(raw).hexdigest() != item["sha1"] or not raw.startswith(
            b"\xff\xd8"
        ):
            raise ValueError("Review changed photograph " + key)
        if not file.exists():
            file.write_bytes(raw)
        yield key, file, {**item, **original_pose(file, boundary)}


def prepare():
    views = []
    for key, _, item in reviewed():
        fields = {k: v for k, v in item.items() if k not in ("url", "sha1", "title")}
        views.append({"id": key, **fields})
    subprocess.run(
        ["node", "scripts/camera-thumbs.mjs", *[p["id"] for p in views]], check=True
    )
    save(Path("src/streetCameras.json"), views)
    print(len(views), "camera positions and local thumbnails")


def save(path, items):
    path.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--survey", action="store_true", help="List candidates without publishing them"
    )
    ROOT.mkdir(exist_ok=True)
    if parser.parse_args().survey:
        survey()
    else:
        prepare()
