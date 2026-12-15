# 지도 데이터

## 건물·도로·경계·수계

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). OpenStreetMap과 Overture Buildings를 가공한 데이터베이스를 [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)으로 제공합니다. 가공본과 재생성 스크립트는 각각 [public/data](public/data)와 [scripts](scripts)에 있습니다.

- [BBBike 서울 추출본](https://download.bbbike.org/osm/bbbike/Seoul/)은 2026-12-12 UTC 스냅샷을 사용했습니다. 서초구는 [OSM relation 2414779](https://www.openstreetmap.org/relation/2414779)를 따릅니다. 서울 추출 영역을 벗어나는 [한강 relation 152336](https://www.openstreetmap.org/relation/152336)은 OSM API의 전체 형상으로 보완했습니다.
- [Overture Buildings 2026-11-18.0](https://docs.overturemaps.org/examples/overture-tiles/)의 PMTiles에서 원본이 [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)인 건물만 골랐습니다. 분할된 형상을 결합하고 기존 건물과 겹치는 윤곽을 걸러 냈습니다. 서초구 안의 6,681개 폴리곤이 이 자료에서 왔습니다.
- East Asian Buildings © Qian Shi, Jiajun Zhu, Zhengyu Liu, Haonan Guo, Mengxi Liu, Zihong Liu, Xiaoping Liu (2023). *A first high-quality vector data of buildings in East Asian countries based on a comprehensive large-scale mapping framework*. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 이 프로젝트에서 좌표 변환, 영역 추출, 단순화와 높이 추정을 적용했습니다.

## 건축물대장 연결

[서울특별시 건축물대장 표제부 OA-22424](https://data.seoul.go.kr/dataList/OA-22424/S/1/datasetView.do)에서 서초구를 필터링한 CSV를 사용했습니다. 이용허락범위 제한 없음. [register.py](scripts/register.py)가 빌드할 때만 다운로드하며 파일은 로컬 캐시에 보관합니다. 저장소에는 주소와 대장 번호를 넣지 않습니다.

도로명과 건물 본번·부번이 같은 주건축물이 한 동뿐이고 OSM 건물 태그 또는 윤곽 안에 든 주소 노드가 유일하게 연결된 경우만 사용합니다. 윤곽 면적이 대장 건축면적의 0.55~1.8배이고 층수와 높이가 유효한지 확인합니다. 17,644행에서 961개를 연결했습니다. 그중 772개는 대장 높이, 167개는 대장 층수로 높이를 계산하고 22개는 기존 OSM 높이를 유지합니다. 위치가 맞아도 원본 시점과 면적 차이로 오차가 생길 수 있습니다. 지하로 명시된 건물은 지상 메시에서 제외합니다.

### 지붕 형태

대장의 지붕코드명과 기타지붕명을 대조했습니다. `city.gz` 건물 레코드의 여섯 번째 필드가 1이면 평지붕(416개), 2이면 경사(42개), 3이면 기와(21개), 4이면 평지붕과 경사·기와가 섞인 건물(6개)입니다. 콘크리트처럼 형태가 불명확한 476개는 필드를 생략합니다. 혼합과 미상은 기본 평면 표현을 유지합니다.

경사·기와 건물은 가장 긴 벽과 평행한 용마루를 가정하고 지붕을 두 경사면으로 나눕니다. 용마루의 높이는 기존 건물 높이에 맞춥니다. 경사도, 방향, 기와 색상은 추정값입니다. `npm test`에서 안뜰을 제외한 투영 면적과 최고점을 확인합니다.

## 위성 영상과 표면고도

- [Sentinel-2 L2A](https://registry.opendata.aws/sentinel-2-l2a-cogs/)의 `S2C_52SCG_20260516_0_L2A` True Color Image를 재투영하고 범위별 WebP로 변환했습니다. [Copernicus 인용 지침](https://documentation.dataspace.copernicus.eu/FAQ.html)을 참고했습니다.
- [Copernicus DEM GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)의 N37 E126·E127 타일을 병합해 근경 25m, 원경 100m 간격으로 리샘플링했습니다.

Contains modified Copernicus Sentinel data 2026.

Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## 삼성 서초사옥 외벽 사진

[Samsung headquarters](https://commons.wikimedia.org/wiki/File:Samsung_headquarters.jpg) © [Oskar Alexanderson](https://www.flickr.com/photos/39610980@N05/3651368549) · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/). [가공한 외벽 텍스처](public/data/seocho-glass.webp)에도 CC BY-SA 2.0을 적용합니다. 원본의 서로 다른 두 외벽 구간을 투영 변환으로 정면에 맞추고 한 장의 WebP 아틀라스에 담았습니다. 건물의 각 면에 일부 구간을 반복하며 실제 촬영되지 않은 면의 창문 배치는 근사입니다.

원본을 갱신할 때는 Chrome이 설치된 환경에서 `node scripts/facade.mjs`를 실행합니다. [텍스처 생성 스크립트](scripts/facade.mjs)가 원본 SHA-256을 검사하고 기준점 네 개씩을 사용해 UV에 대응하는 픽셀을 샘플링합니다. 뷰어는 로컬의 가공본만 불러옵니다.

## 파일 형식

기준점은 북위 37.47°, 동경 127.02°입니다. 작은 영역을 평면으로 근사해 경도 1°당 88,450m, 위도 1°당 110,990m를 적용합니다. Three.js에서 +X는 동쪽, +Y는 위쪽, +Z는 남쪽입니다. 바이너리 배열은 little-endian입니다.

| 파일 | 구조 |
| --- | --- |
| `city.gz` | gzip JSON. 건물과 도로의 필드 순서는 [data.ts](src/data.ts)에 있습니다. 평면 좌표 단위는 0.25m, 높이와 폭은 0.1m입니다. |
| `terrain.gz`, `horizon.gz` | 각각 769×769, 641×641의 Uint16 고도 격자입니다. 단위는 0.1m입니다. |
| `seoul.webp`, `region.webp` | 각각 19.2km, 44.8km 정사각형 영역을 덮는 지표 텍스처입니다. |
| `canopy.gz` | 녹지와 도로 주변의 수목 위치 후보입니다. Int16으로 X, Z를 번갈아 저장하며 단위는 1/3m입니다. |
| `streams.gz`, `ao.webp` | 하천·연못의 Uint8 마스크와 건물·수목 주변의 ambient occlusion 텍스처입니다. |
| `seocho-glass.webp` | 삼성 서초사옥 두 동의 외벽을 담은 1,024×512 텍스처 아틀라스입니다. |
| `*.glb.gz` | gzip으로 압축한 glTF 2.0 바이너리 7개입니다. 정점 단위는 m이고 메시의 `extras.origin`에 지도 좌표의 원점을 저장합니다. `_FEATURES`는 재질 구분, 패턴 시드, 층수 등 부가 값입니다. |
| `sources.json` | 원본 버전, 서울 PBF의 SHA-256과 레코드 집계입니다. |

## 데이터 재생성

저장소에 가공본을 포함하므로 뷰어 실행에는 아래 절차가 필요 없습니다. 원본을 갱신하려면 저장소 루트에서 실행합니다. Python 3.9에서 검증했습니다.

```sh
npm ci
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r scripts/requirements.txt
python scripts/source.py
python scripts/footprints.py
python scripts/build.py
python scripts/landscape.py
npm run landmarks
npm test
```

다운로드와 중간 결과는 `.cache/`에 보관합니다. 기존 캐시가 있으면 재사용합니다. BBBike와 OSM API는 최신 자료를 반환하므로 새로 다운로드하면 결과가 달라질 수 있습니다. Overture 릴리스를 갱신할 경우 [footprints.py](scripts/footprints.py)의 RELEASE와 원본 필터를 확인합니다.

## 랜드마크의 기본 모델과 상세 모델

[건물 메시 생성 코드](src/architecture.ts)의 `landmark()`가 건물 타입과 층수, 세빛섬의 경우 중심 위치를 사용해 ID를 정합니다. 브라우저의 [Web Worker](src/mesh.worker.ts)와 [GLB 생성 스크립트](scripts/landmarks.mjs)가 같은 `structure()`를 호출합니다. 상세 모델에는 창틀과 지붕 부재가 추가됩니다. 지형이나 건물의 치수, 공통 메시 코드를 변경했다면 `npm run landmarks`로 함께 갱신합니다.

- GT타워는 `gt-tower`, 삼성 서초사옥 두 동은 `samsung-electronics`와 `samsung-ct`입니다.
- 오페라하우스는 `opera-house`, 세빛섬 세 동은 `sevit-a`, `sevit-b`, `sevit-c`입니다.
- [LOD 코드](src/landmarks.ts)가 모델 이름, 속성과 기준 위치를 확인한 후 뷰어의 셰이더를 적용합니다. GLB를 따로 열면 기본 정점 색상이 보입니다. 외벽 사진과 주변 반사는 뷰어에서 합성합니다.

## 입체 모델 참고 자료

[서울시 달빛무지개분수](https://hangang.seoul.go.kr/www/contents/856.do?mid=849), [세빛섬 시설 소개](https://www.somesevit.co.kr/kr/company/facilities.do), [KPF 삼성 서초사옥](https://www.kpf.com/project/samsung-seocho), [GT타워](https://c-a-b.org.uk/aluminium-projects/g-t-tower/)를 참고해 특징을 단순화했습니다. 각 사이트의 사진은 포함하지 않았습니다.

## 옥상 사진과 정사영상

[대법원 별관](https://barmi.github.io/seocho-3d-astra/?landmark=court)에는 [Supreme Court of Korea (2020)](https://commons.wikimedia.org/wiki/File:Supreme_Court_of_Korea_(2020).jpg) © Seoul Institute · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)을 사용했습니다. 각 별관에서 옥상 평면의 기준점 네 개를 지정해 투영 변환하고 지붕 윤곽으로 잘랐습니다. 원본에서 보이는 일부 구역 약 2,900㎡를 매핑했습니다. 카메라 각도에 따라 선명도에 차이가 있고, 녹지나 턱처럼 평면 위로 튀어나온 물체는 위치 오차가 있습니다. 촬영 당시 색상과 그림자가 남습니다.

[방배동 아파트 9개 동](https://barmi.github.io/seocho-3d-astra/?landmark=bangbae)의 옥상 약 5,482㎡에 국토교통부 국토지리정보원의 [국토위성 1호 L2G 위성정사영상](https://www.ngii.go.kr/nlsc/service/datause1)을 사용했습니다. 촬영일은 2024-06-06이고 영상 ID는 `C1_20240606014634_17816_00317899_L2G`입니다. [공공데이터포털 국토위성정보](https://www.data.go.kr/data/15101976/fileData.do)의 [공공누리 제1유형](https://www.kogl.or.kr/info/licenseType1.do)을 따릅니다. 영등포구 샘플의 동쪽 끝이 서초구 일부와 겹칩니다.

원본은 2m급으로, RGB 각 밴드에 좌표계가 내장되어 있지 않습니다. 부속 XML의 경위도로 범위를 찾고 12층 옥상 모서리 네 곳을 기준으로 위치를 보정했습니다. RGB 밴드의 명암을 조정하고 영상에서 확인한 9개 동의 지붕으로 자릅니다. 다른 높이의 옥상은 같은 보정값으로 맞지 않을 수 있어 제외했습니다.

[생성 스크립트](scripts/orthophoto.py)는 서초구의 로컬 좌표계에 256m 단위 WebP 타일과 지붕별 색인 `roof-index.gz`를 만듭니다. 출력 간격은 대법원과 일반 GeoTIFF에서 25cm, 방배동에서 50cm이며 원본의 해상도와는 다릅니다. Web Worker가 지붕 메시의 삼각형을 타일에 연결하고 지붕에만 사진을 표시합니다. 건물 윤곽이 바뀌면 색인을 다시 생성합니다.

```sh
python scripts/test_orthophoto.py
python scripts/orthophoto.py --include-satellite
python scripts/orthophoto.py --geotiff /path/to/ortho.tif --output .cache/ortho
```

두 번째 명령은 공개본의 두 타일을 다시 만듭니다. 최초 실행 때 위성 샘플 ZIP 약 197MiB를 받습니다. 옵션 없이 실행하면 대법원 타일만 색인에 넣습니다. 마지막 명령은 좌표계가 포함된 8비트 RGB 정사영상 하나로 별도 타일 세트를 만듭니다. 원본의 촬영 시점과 지붕 윤곽 정합, 이용 조건을 확인하고 생성한 세트와 색인을 함께 교체합니다. 현재 공개본에는 서초구 전역의 [국토지리정보원 항공 정사영상](https://www.data.go.kr/data/15059919/fileData.do)이 포함되지 않았습니다. 고층 건물은 일반 정사영상에서도 지붕이 옆으로 밀릴 수 있습니다. 경사 지붕과 단차가 있는 일부 고층부는 자동 매핑에서 제외합니다.

## 서초구 거리 사진 조사

[OpenStreetView-5M](https://huggingface.co/datasets/osv5m/osv5m) © Astruc et al. (CVPR 2024) 및 Mapillary 촬영자 · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [논문의 표본 수집 방법](https://arxiv.org/html/2404.18873v1)과 [좌표 색인](https://huggingface.co/datasets/giahuy4205/osv5m-geographic-index)을 참고했습니다. 서초구 경계로 필터링하고 미터 단위로 변환한 [지점 목록](src/streetSample.json)도 CC BY-SA 4.0으로 제공합니다. 키는 사진 ID, 값은 [동쪽 m, 남쪽 m]입니다.

- OSV-5M의 train 32곳과 test 1곳이 경계 안에 있습니다. 원본 데이터셋에서 33장의 구도와 가림을 검사했습니다. 촬영 방향이 도로 쪽이거나 가로수·차량에 가린 장면도 포함합니다. 지점 수는 외벽에 사용할 수 있는 사진 수와 다릅니다.
- 2026-12-12 OSM 추출본에서 서초구 노드 또는 첫 노드가 서초구에 있는 웨이 21개가 Mapillary 사진 ID 14개를 참조합니다. 이 중 1개는 OSV-5M과 겹칩니다. 객체 위치는 카메라 좌표로 사용하지 않습니다.
- [조사 스크립트](scripts/street_coverage.py)는 원본 데이터 재생성 후 `python scripts/street_coverage.py`로 실행합니다. [Mapillary API](https://www.mapillary.com/developer/api-documentation)의 최신 전수 통계가 아니며 사진이 추가되거나 원본 링크가 만료될 수 있습니다. 공개본에 토큰을 넣지 않습니다.

## 거리 사진을 외벽에 매핑하는 과정

[거리 사진 빌드](scripts/street-facades.mjs)는 원본 해시를 확인하고 [투영 변환](scripts/atlas.mjs)으로 외벽 패널 네 개를 WebP 한 장에 담습니다. 촬영자가 서 있던 지점과 외벽 건물의 위치가 다릅니다. 사람이 사진과 지도에서 목표 건물 내부 지점과 사진 속 네 모서리를 먼저 지정합니다. 이후 건물 윤곽 검색과 UV 매핑은 자동입니다. 후보가 하나로 정해지지 않으면 생성을 중단합니다. `node scripts/street-facades.mjs`로 재생성합니다.

| 위치 | 출처와 이용 조건 | 적용 범위 |
| --- | --- | --- |
| 좌상단 | [Mapillary 466808117956296](https://www.mapillary.com/app/?pKey=466808117956296) © [miguel_andrade](https://www.mapillary.com/app/user/miguel_andrade) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 서초구에서 신논현역 건너편 강남구 어반하이브를 찍은 사진. 원형 개구부가 있는 외벽 |
| 우상단 | [Mapillary 483239906264591](https://www.mapillary.com/app/?pKey=483239906264591) © [deniscarriere](https://www.mapillary.com/app/user/deniscarriere) · CC BY-SA 4.0 | 양재동 상가 후보의 가로 창. 촬영 좌표와 인접 OSM 참조로 추정한 위치 |
| 좌하단 | [Seocho Garak Tower East](https://commons.wikimedia.org/wiki/File:Seocho_Garak_Tower_East.jpg) © LittleT889 · CC BY-SA 4.0 | GT타워 곡면의 유리 |
| 우하단 | [Arirang Tower](https://commons.wikimedia.org/wiki/File:Arirang_Tower_in_Seocho-gu,_Seoul,_South_Korea.jpg) © Michael Comella · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 아리랑타워의 석재와 세로 유리창 |

Mapillary 사진 두 장은 [OSV-5M 원본 릴리스](https://huggingface.co/datasets/osv5m/osv5m/tree/cff33609b56b54d8743b7ee7a416eb8433e9a681)에서 각 JPEG의 바이트 범위만 읽습니다. 원본을 잘라 원근 보정·리샘플링한 각 패널은 위의 라이선스를 유지합니다. 건물의 다른 면에도 패턴이 반복됩니다. 촬영 시점과 현황은 다를 수 있습니다.

## 다른 건물의 외벽과 옥상 재질

[재질 빌드](scripts/materials.mjs)는 `node scripts/materials.mjs`로 다시 실행할 수 있습니다. 1024×1024 WebP 두 장에 네 패널씩 담습니다. 원본 SHA-256을 검사한 후 각 패널을 잘라 크기와 원근을 보정합니다. 사진별 라이선스는 가공한 패널에도 유지됩니다.

- `wall-materials.webp`는 [Poly Haven](https://polyhaven.com/license) CC0 재질인 [벽돌](https://polyhaven.com/a/brick_wall_001), [콘크리트 타일](https://polyhaven.com/a/concrete_tile_facade), [골강판](https://polyhaven.com/a/corrugated_iron_02), [도장 콘크리트](https://polyhaven.com/a/painted_concrete)를 사용합니다. 벽 방향과 미터 단위 좌표를 기준으로 크기를 정하고, 옥상에는 도장면의 명암을 섞습니다.
- `neighborhood.webp`는 아래 순서대로 서초동 건물의 창문과 벽을 추출했습니다. 사진이 없는 건물에 유형별로 적용한 예시입니다. 각 건물의 실제 외벽과 다를 수 있습니다. 창문 조명과 유리 반사를 유지하고 먼 거리에서는 사진 비중을 줄입니다.

| 패널 | 원본과 촬영자 | 라이선스 |
| --- | --- | --- |
| 아파트 | [Seocho-dong Acrovista 20181123 140840.jpg](https://commons.wikimedia.org/wiki/File:Seocho-dong_Acrovista_20181123_140840.jpg) from Wikimedia Commons by LERK | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 상가 | [Seocho-dong, Seoul.jpg](https://commons.wikimedia.org/wiki/File:Seocho-dong,_Seoul.jpg) © lazy fri13th | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| 석재 외벽과 창 | [Supreme Court of Korea (2020)](https://commons.wikimedia.org/wiki/File:Supreme_Court_of_Korea_(2020).jpg) © Seoul Institute | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 유리 외벽 | [Seocho Garak Tower East](https://commons.wikimedia.org/wiki/File:Seocho_Garak_Tower_East.jpg) © LittleT889 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
