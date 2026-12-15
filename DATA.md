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
python scripts/map_overlay.py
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

[거리 사진 빌드](scripts/street-facades.mjs)는 자동으로 선택한 벽면과 미리 지정한 랜드마크를 함께 [WebP 아틀라스](public/data/street-fronts.webp)에 넣습니다. 세 랜드마크는 어반하이브, GT타워, 아리랑타워입니다. 세 곳은 기준점과 원본 사진의 네 모서리를 미리 지정했습니다. 자동 매핑에는 건물 내부의 핀이나 수동으로 입력한 픽셀 좌표가 필요하지 않습니다.

### 자동 매핑 재현하기

프로젝트 루트에서 Node.js, Chrome, Python 가상환경을 준비합니다. 뷰어 실행과 Pages 배포는 저장소에 포함된 결과 파일을 사용합니다.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
.venv/bin/python scripts/street_cameras.py
npm run facades
.venv/bin/python scripts/test_street_cameras.py
.venv/bin/python scripts/test_auto_facades.py
npm test
```

1. [사진 목록](scripts/osv-photos.json)에서 OSV-5M의 고정 버전, ZIP 내부 오프셋, 길이와 해시를 확인합니다. 필요한 JPEG만 HTTP Range로 가져와 SHA-256을 확인하고 `.cache`에 보관합니다. 첫 실행에는 네트워크가 필요합니다. 원본 사진은 사이트에 업로드하지 않습니다.
2. [OpenCV 검출기](scripts/auto_facades.py)가 이미지 상부의 선분 쌍을 찾고 안쪽에 여러 창 경계가 있는지 확인합니다. 원근을 보정한 두 구간의 밝기 분포가 유사하고, 초록색 가림이 적은 패널을 선택합니다. 범용 건물 인식 모델은 아니며 가로로 긴 창이 반복되는 구간에 맞춘 방식입니다.
3. 촬영 지점과 건물 윤곽을 같은 좌표계에 놓습니다. [OSM 참조 지점](scripts/street-anchors.json)이 두 곳 이상이면 같은 건물 안에 있는지 확인합니다. 양재동에서는 [노드 3732523505](https://www.openstreetmap.org/node/3732523505)와 [노드 3732523507](https://www.openstreetmap.org/node/3732523507)이 같은 사진을 참조합니다. 두 지점으로 향하는 선이 같은 건물의 동일한 외벽에 먼저 닿아야 합니다. 이 목록은 [촬영 지점 조사](scripts/street_coverage.py) 때 생성됩니다. © OpenStreetMap contributors · ODbL 1.0.
4. 참조 지점이 부족한 경우 카메라의 방향과 가로 화각으로 패널 좌우와 중앙의 세 방향을 구합니다. 3~85m 범위에서 가장 먼저 만나는 벽이 모두 같아야 합니다. 모서리에 걸치거나 위치가 모호하면 건너뜁니다. 평면상의 윤곽을 사용하므로 건물 높이 차이, 가로수와 유리 반사까지 정확하게 판별할 수는 없습니다.
5. 사진마다 `.cache/auto-fronts.json`에 선택 결과와 제외 사유를 남깁니다. 같은 벽에 후보가 여러 장이면 점수가 높은 사진을 고릅니다. [자동 매핑 결과](src/autoFronts.json)는 외벽 인덱스, 좌우 방향, 아틀라스 위치와 저작자 표시를 담습니다. 지정된 면에만 패널을 반복하고 다른 면의 재질은 유지합니다.

OSV-5M 33장과 Commons 20장 중 각각 한 장이 창 패턴과 건물 위치 조건을 통과했습니다. 51장은 반복 패턴 검출 기준을 통과하지 못했습니다. 이 비율은 서초구 전체의 커버리지를 뜻하지 않습니다.

### 거리 사진 수집과 검증

2026년 12월 15일에 수집한 표본입니다. 검색 결과는 시기와 검색 반경에 따라 달라집니다.

| 출처 | 조사 결과 | 사용 범위 |
| --- | --- | --- |
| [KartaView Photos API](https://kartaview.org/doc/photos) | 서초구를 덮는 네 구역에서 페이지 단위로 조회한 사진 중 서초구 안에 539장, 11개 시퀀스 | 사진과 시퀀스의 `fieldOfView` 및 시퀀스의 `cameraParameters.hFoV`가 모두 0이라 이번 매핑에서 제외 |
| [Wikimedia Commons](https://commons.wikimedia.org/) | 22개 지점 반경 1.6km와 주민센터 이름을 검색해 중복을 제거한 파일 744개 중 위치·방향·초점거리·라이선스 등 조건을 충족한 후보 186개 | 실내·음식 등도 포함된 후보에서 거리와 외관을 확인한 20장을 선정. 진북 기준 4장, 자북 기준 16장 |

[수집 스크립트](scripts/street_cameras.py)는 [GeoSearch](https://www.mediawiki.org/wiki/API:Geosearch)와 [Imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo)를 사용합니다. API 키는 필요 없습니다. 추가 수집은 다음 순서로 실행합니다.

1. `.venv/bin/python scripts/street_cameras.py --survey`로 `.cache/cameras/candidates.json`을 생성합니다. 검색 중심은 스크립트의 `SITES`에 추가할 수 있습니다. 후보를 자동으로 공개하지 않습니다.
2. 원본에서 촬영 대상, 가림, 편집 여부, 위치, 권리와 저작자 표시를 확인합니다. [검토한 사진 목록](scripts/street-views.json)에 Commons 페이지 ID를 키로 추가합니다. 표시명 `name`을 지정하고 후보의 `title`, `author`, `license`, `url`, `sha1`을 기록합니다.
3. `.venv/bin/python scripts/street_cameras.py`로 해시를 검증한 원본을 로컬 캐시에 받고 원본 EXIF를 다시 읽습니다. 웹에 포함하는 파일은 [카메라 정보](src/streetCameras.json)와 긴 변이 최대 560px인 WebP 미리보기입니다. EXIF 회전을 반영해 비율을 유지합니다. 원본 링크와 저작자, 라이선스는 사진마다 표시합니다.
4. `npm run facades`로 기존 표본과 검토한 사진을 함께 처리합니다. Commons 후보에는 `wc` 접두사를 붙여 Mapillary ID와 구분합니다. [테스트](scripts/test_street_cameras.py)에서는 원본 EXIF와 생성 파일, 방향 변환 및 매핑한 건물을 대조합니다.

`GPSImgDirectionRef`가 T이면 `GPSImgDirection`을 그대로 사용합니다. M이면 촬영일과 GPS 좌표로 [WMM](https://www.ncei.noaa.gov/products/magnetic-declination) 자기편각을 구해 더합니다. [pyGeoMag](https://pygeomag.readthedocs.io/en/latest/api.html)의 해당 연도 모델과 해발 0km를 사용합니다. 촬영 방향이 없거나 북쪽 기준이 불명확하면 건너뜁니다. 이동 방향은 사용하지 않습니다.

가로 화각은 [35mm 환산 초점거리](https://www.cipa.jp/std/documents/e/DCG-X001-2018_E.pdf)를 기준으로 핀홀 카메라를 가정해 계산합니다. 회전을 반영한 이미지 폭을 `w`, 높이를 `h`, 환산 초점거리(mm)를 `f`라 할 때 다음 식을 사용합니다.

```text
equivalentWidth = hypot(36, 24) × w / hypot(w, h)
horizontalFOV = 2 × atan(equivalentWidth / (2 × f)) × 180 / π
```

화각은 실측값과 다를 수 있습니다. 디지털 줌과 크롭, 광각 렌즈 왜곡, 촬영자의 자세, 고층 건물 주변의 나침반·GPS 오차를 모두 보정할 수 없습니다. 부채꼴 길이는 방향을 읽기 위한 표시입니다. 건물까지의 거리나 실제 가시 영역을 뜻하지 않습니다.

### 촬영 방향이 있는 거리 사진 추가하기

공개 재사용이 가능한 Mapillary의 일반 원근 사진을 추가할 수 있습니다. `npm run facades -- --photos .cache/frames.json`처럼 실행합니다. JSON의 키는 신규 Mapillary 사진 ID이고 각 값은 다음 필드를 갖습니다.

| 필드 | 내용 |
| --- | --- |
| `file`, `author` | JSON 파일 기준 JPEG 경로와 원본 촬영자 계정 |
| `latitude`, `longitude` | WGS84 위도와 경도 |
| `heading`, `hfov` | 진북 기준 시계방향 촬영 방위각과 가로 화각. 단위는 도 |
| `sha256` | 선택 사항. 지정하면 원본 바이트와 비교 |

수평에 가까운 원근 사진을 사용합니다. 360도 파노라마, 촬영 방향이 없는 추가 사진, 큰 카메라 기울기는 지원하지 않습니다. 아틀라스는 한 변에 최대 8개 패널을 넣습니다. 사진별 권리와 촬영 시점, 자동 선택 결과는 공개 전에 확인합니다. 이 작업은 로컬 데이터 빌드에서 수행하며 사이트에서는 거리 사진을 열 때 선택한 WebP 미리보기만 읽습니다.

### 외벽 사진 출처

| 위치 | 출처와 이용 조건 | 적용 범위 |
| --- | --- | --- |
| 1행 1열 | [Mapillary 466808117956296](https://www.mapillary.com/app/?pKey=466808117956296) © [miguel_andrade](https://www.mapillary.com/app/user/miguel_andrade) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | 서초구에서 신논현역 건너편 강남구 어반하이브를 찍은 사진. 원형 개구부가 있는 외벽 |
| 1행 2열 | [Mapillary 483239906264591](https://www.mapillary.com/app/?pKey=483239906264591) © [deniscarriere](https://www.mapillary.com/app/user/deniscarriere) · CC BY-SA 4.0 | 양재동 상가의 가로 창. OSM과 촬영 좌표로 자동 추정한 한 면 |
| 1행 3열 | [Seocho Garak Tower East](https://commons.wikimedia.org/wiki/File:Seocho_Garak_Tower_East.jpg) © LittleT889 · CC BY-SA 4.0 | GT타워 곡면의 유리 |
| 2행 1열 | [Arirang Tower](https://commons.wikimedia.org/wiki/File:Arirang_Tower_in_Seocho-gu,_Seoul,_South_Korea.jpg) © Michael Comella · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 아리랑타워의 석재와 세로 유리창 |
| 2행 2열 | [잠원동 주민센터](https://commons.wikimedia.org/?curid=43683414) © 안우석 · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | 2014년 6월 13일 촬영한 상층 유리창 일부. 원근·밝기 보정 후 자동 매핑한 한 면 |

Mapillary 사진 두 장은 [OSV-5M 원본 릴리스](https://huggingface.co/datasets/osv5m/osv5m/tree/cff33609b56b54d8743b7ee7a416eb8433e9a681)에서 각 JPEG의 바이트 범위만 읽습니다. 원본을 잘라 원근 보정·리샘플링한 각 패널은 위의 라이선스를 유지합니다. 기준점을 지정한 세 랜드마크에서는 다른 면에도 패턴이 반복됩니다. 촬영 시점과 현황은 다를 수 있습니다.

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


## 지도 오버레이

[지도 빌더](scripts/map_overlay.py)는 3D 모델과 같은 OpenStreetMap 추출본에서 도로 26,707개 구간과 이름, 역·공원·봉우리 등 208개 지점, 녹지와 수면을 읽습니다. 서초구 경계 바깥의 주변 지역도 포함한 수치입니다. 한강은 3D 모델의 수면 폴리곤을 사용합니다. 좌표를 미터 단위로 반올림해 [map.gz](public/data/map.gz)에 저장합니다. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · ODbL 1.0.

[렌더러](src/streetMap.ts)는 같은 좌표를 북쪽이 위인 미니맵과 3D 카메라에 각각 투영합니다. 높이는 지표 기준입니다. 지명은 건물 뒤에 있는 장소도 표시할 수 있습니다. 도로 폭과 방향 화살표의 빛은 화면 크기에 맞춘 기호입니다. 이동 경로 안내용 지도가 아닙니다.
