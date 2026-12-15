"""Geometry and image checks for the street facade builder."""

import json
from pathlib import Path

import numpy as np
from auto_facades import Facades, detect, local
from source import EAST, LAT, LON, SOUTH


def building(left, right, z):
    return [
        0,
        132,
        0,
        4,
        [[v * 4 for v in (left, z, right, z, right, z + 8, left, z + 8)]],
    ]


def test_faces():
    block = building(-8, 8, -28)
    scene = Facades([block])
    panel = np.array([[40, 10], [60, 10], [60, 40], [40, 40]])
    pose = {"heading": 0, "hfov": 60}
    match = scene.match((0, 0), panel, 100, pose, [])
    assert match and match[1:] == (2, -1)
    assert scene.match((0, 0), panel, 100, {}, []) is None
    assert scene.match((0, 0), panel, 100, {"heading": 180, "hfov": 60}, []) is None
    assert scene.match((0, 0), panel, 100, {"heading": 0, "hfov": 360}, []) is None
    refs = [[n, LON + x / EAST, LAT - 22 / SOUTH] for n, x in enumerate([-3, 3])]
    assert scene.match((0, 0), panel, 100, {}, refs) == match
    assert scene.match((0, 0), panel, 100, {}, refs[:1]) is None
    hidden = Facades([block, building(-5, 5, -13)])
    assert hidden.match((0, 0), panel, 100, {}, refs) is None
    split = Facades([building(-8, 0, -28), building(0, 8, -28)])
    assert split.match((0, 0), panel, 100, pose, []) is None
    assert split.match((0, 0), panel, 100, {}, refs) is None
    assert detect(np.full((256, 320, 3), 128, np.uint8)) is None


def test_sample():
    report = json.loads(Path(".cache/auto-fronts.json").read_text())
    slots = json.loads(Path("src/autoFronts.json").read_text())["faces"]
    samples = json.loads(Path("src/streetSample.json").read_text())
    assert set(samples) <= report["report"].keys()
    assert len(slots) == len(report["selected"])
    for entry in slots:
        assert report["report"][entry["id"]] == "selected"
    shop = next(e for e in slots if e["id"] == "483239906264591")
    assert shop["building"] == "4530,-2073,4540,-2086" and shop["edge"] == 1
    assert local(LON, LAT) == (0, 0)


if __name__ == "__main__":
    test_faces()
    test_sample()
    print(
        "PASS: camera rays, occlusion, ambiguous matches and generated street photo panels"
    )
