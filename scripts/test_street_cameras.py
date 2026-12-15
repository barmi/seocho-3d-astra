"""Check the true-north conversion, projection and reviewed JPEG metadata."""

import json
from pathlib import Path

from street_cameras import pose, reviewed


def test_pose():
    sample = {
        "GPSImgDirectionRef": "M",
        "GPSImgDirection": "35899/196",
        "GPSLatitude": 37.5151361,
        "GPSLongitude": 127.0141,
        "FocalLengthIn35mmFilm": 30,
        "DateTimeOriginal": "2014:06:13 14:26:42",
    }
    jamwon = pose(sample, 3264, 2448)
    assert jamwon["heading"] == 175.11 and jamwon["hfov"] == 59.96
    north = pose({**sample, "GPSImgDirection": 0}, 3264, 2448)
    assert 351 < north["heading"] < 353
    portrait = pose({**sample, "GPSImgDirectionRef": "T"}, 2448, 3264)
    assert portrait["heading"] == 183.16 and portrait["hfov"] < jamwon["hfov"]
    for changes in [
        {"GPSImgDirectionRef": "?"},
        {"GPSImgDirection": 360},
        {"FocalLengthIn35mmFilm": 0},
        {"DateTimeOriginal": "2007:02:01"},
    ]:
        try:
            pose({**sample, **changes}, 3264, 2448)
        except ValueError:
            continue
        raise AssertionError(changes)


def test_review():
    views = {v["id"]: v for v in json.loads(Path("src/streetCameras.json").read_text())}
    sources = {key: data for key, _, data in reviewed()}
    assert views.keys() == sources.keys()
    for key, item in views.items():
        assert item["author"] and item["license"]
        assert all(k == "id" or sources[key][k] == v for k, v in item.items())
    mapped = json.loads(Path("src/autoFronts.json").read_text())["faces"]
    center = next(f for f in mapped if f["id"] == "wc43683414")
    assert center["building"] == "-2186,-19968,-2175,-20009" and center["edge"] == 1
    assert center["author"] == views["43683414"]["author"]


if __name__ == "__main__":
    test_pose()
    test_review()
    print(
        "PASS: true and magnetic bearings, EXIF rotation, reviewed cameras and Jamwon wall"
    )
