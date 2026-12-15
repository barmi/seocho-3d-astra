"""Regression test for the orientation of a north-up GeoTIFF and its courtyard mask."""

import tempfile
from pathlib import Path

import numpy as np
import rasterio as rio
from orthophoto import ortho, project
from shapely import box
from source import EAST, LAT, LON, SOUTH


def test_warp():
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "sample.tif"
        with rio.open(
            source,
            "w",
            driver="GTiff",
            width=1024,
            height=1024,
            count=3,
            dtype="uint8",
            crs="EPSG:4326",
            transform=rio.Affine(0.25 / EAST, 0, LON, 0, 0.25 / SOUTH, LAT),
        ) as ds:
            pixels = np.full((3, 1024, 1024), 110, dtype="uint8")
            pixels[0, :512] = 200
            ds.write(pixels)
        roof = box(10, 10, 210, 210).difference(box(50, 50, 100, 100))
        [(name, _, _, _, tile, keys)] = list(ortho(source, [("test", roof)]))
        assert name == "roof-0-0" and keys == ["test"]
        assert tile[80, 80, 0] == 200 and tile[720, 80, 0] == 110
        assert tile[300, 300, 3] == 0 and tile[80, 80, 3] == 255 and tile[3, 3, 3] == 0
        a, b = project(
            [(0, 0), (5, 0), (5, 10), (0, 10)],
            [(1, 1), (11, 1), (11, 11), (1, 11)],
            2.5,
            5,
        )
        assert np.allclose([a, b], [6, 6])
        print("PASS: planar projection, GeoTIFF coordinates and courtyard alpha")


if __name__ == "__main__":
    test_warp()
