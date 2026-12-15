"""Match the Seoul building register to a single footprint using road addresses."""

import csv
import hashlib
import re
from collections import defaultdict

import osmium
import requests
import shapely as shp
from source import CACHE, EAST, LAT, LON, PBF, SOUTH

DATASET = "OA-22424"
FILE = CACHE / "seocho-register.csv"


def register():
    if not FILE.exists():
        response = requests.post(
            "https://datafile.seoul.go.kr/bigfile/iot/sheet/csv/download.do",
            data={
                "srvType": "S",
                "infId": DATASET,
                "serviceKind": 1,
                "pageNo": 1,
                "gridTotalCnt": "",
                "ssUserId": "SAMPLE_VIEW",
                "strWhere": "",
                "strOrderby": "",
                "filterCol": "SGG_CD_NM",
                "txtFilter": "서울특별시 서초구",
            },
            headers={"Referer": "https://data.seoul.go.kr/"},
            timeout=120,
        )
        response.raise_for_status()
        if "지상층수".encode("cp949") not in response.content[:2500]:
            raise ValueError("Unexpected Seoul register response")
        FILE.write_bytes(response.content)
    by_address = defaultdict(list)
    with FILE.open(encoding="cp949", newline="") as f:
        rows = list(csv.DictReader(f))
    for row in rows:
        if row["시군구코드명"] != "서울특별시 서초구" or row["주부속구분코드명"] != "주건축물":
            continue
        street, number, sub = (
            row[k].strip() for k in ("새주소도로코드명", "새주소주지번", "새주소부지번")
        )
        if not street or not number:
            continue
        if sub and sub != "0":
            number += "-" + sub
        by_address[street, number].append(row)
    info = {
        "dataset": DATASET,
        "rows": len(rows),
        "sha256": hashlib.sha256(FILE.read_bytes()).hexdigest(),
    }
    return {k: v[0] for k, v in by_address.items() if len(v) == 1}, info


def underground(tags):
    return tags.get("location") == "underground" or (
        tags.get("layer", "").startswith("-") and "지하" in tags.get("name", "")
    )


def roof_code(row):
    # Some descriptions combine several sections. Avoid assuming a single ridge there.
    note = row["기타지붕명"].replace(" ", "")
    flat = bool(re.search("평[스슬][라래]브|평지붕|평옥개|평옥상", note))
    tiled = "기와" in note or "기와" in row["지붕코드명"]
    pitched = "경사" in note
    if flat and (pitched or tiled):
        return 4
    if flat:
        return 1
    if tiled:
        return 3
    return 2 if pitched else 0


def match(items, boundary):
    entries, info = register()
    shapes, ids = [], []
    candidates = defaultdict(set)
    direct = set()
    for i, (tags, p) in enumerate(items):
        if "building:part" in tags or not boundary.contains(p.centroid):
            continue
        shapes.append(p)
        ids.append(i)
        key = (tags.get("addr:street"), tags.get("addr:housenumber"))
        if key in entries:
            candidates[key].add(i)
            direct.add(i)
    tree = shp.STRtree(shapes)
    for node in osmium.FileProcessor(str(PBF), osmium.osm.NODE):
        if "addr:housenumber" not in node.tags:
            continue
        key = (node.tags.get("addr:street"), node.tags["addr:housenumber"])
        if key not in entries or not node.location.valid():
            continue
        point = shp.Point((node.lon - LON) * EAST, (node.lat - LAT) * SOUTH)
        hits = tree.query(point, predicate="within")
        if len(hits) == 1:
            candidates[key].add(ids[hits[0]])
    unique = defaultdict(list)
    for key, matches in candidates.items():
        if len(matches) == 1:
            unique[next(iter(matches))].append(entries[key])
    found = {}
    for i, rows in unique.items():
        if len(rows) != 1:
            continue
        row = rows[0]
        area = float(row["건축면적"] or 0)
        h = float(row["높이"] or 0)
        floors = int(row["지상층수"] or 0)
        if not area or not 0.55 < items[i][1].area / area < 1.8:
            continue
        if not 1 <= floors <= 90:
            continue
        if h and not 2.1 < h / floors < 8:
            continue
        found[i] = (h, floors, row["주용도코드명"], roof_code(row))
    info.update(matched=len(found), direct=len(direct.intersection(found)))
    return found, info
