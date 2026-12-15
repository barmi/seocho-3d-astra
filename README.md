# 서초구 3D

[**3D 지도 열기**](https://barmi.github.io/seocho-3d-astra/) · [**그림으로 보는 제작 과정**](docs/MAKING_OF.md) · [건물 외형 개선 전후](docs/MAKING_OF.md#건물-외형-개선-결과)

서울 서초구와 한강 일대를 돌아볼 수 있는 Three.js 지도입니다. 반포한강공원에서 출발해 강남역, 예술의전당, 양재시민의숲, 청계산으로 이동하거나 서초구 전체를 내려다볼 수 있습니다.

![반포대교, 세빛섬과 서초구 스카이라인](docs/banpo.jpg)

| [반포 노을](docs/sunset.jpg) | [달빛무지개분수 야경](docs/night.jpg) |
| --- | --- |
| ![반포 노을](docs/sunset.jpg) | ![반포 야경](docs/night.jpg) |
| [강남역과 삼성 서초사옥](docs/gangnam.jpg) | [서초구 경계](docs/district.jpg) |
| ![강남역](docs/gangnam.jpg) | ![서초구 전체](docs/district.jpg) |

## 지도와 방위 확인하기

오른쪽 위 **지도** 버튼이나 `M` 키로 도로명·지명과 미니맵을 켜고 끕니다. 미니맵은 위쪽이 북쪽이며 파란 화살표는 화면 중심에서 바라보는 방향을 나타냅니다. **현재 위치**와 **방향 맞춤**을 켜면 GPS와 방향 센서를 따라갑니다. 미니맵을 펼치고 원하는 지점을 누르면 그곳으로 이동하며 위치 추적이 종료됩니다. [지도 표시 없이 열기](https://barmi.github.io/seocho-3d-astra/?map=0)도 가능합니다.

## 도로 살펴보기

[강남역 사거리](https://barmi.github.io/seocho-3d-astra/?landmark=junction)와 [반포대교 남단](https://barmi.github.io/seocho-3d-astra/?landmark=ramps)에서 도로 연결부를 살펴볼 수 있습니다. [노면과 차선 개선 전후](docs/MAKING_OF.md#도로를-지형과-연결하기)에서는 같은 시점의 화면을 비교합니다.

## 옥상 살펴보기

[옥상과 외벽 개선 전후를 같은 위치에서 비교하기](docs/MAKING_OF.md#옥상과-거리-사진을-실제-건물에-맞추기)

[방배동 아파트 9개 동](https://barmi.github.io/seocho-3d-astra/?landmark=bangbae)에는 국토지리정보원의 2024년 6월 6일 [위성정사영상](DATA.md#옥상-사진과-정사영상)을 적용했습니다. 원본은 2m급이라 작은 구조물이 흐릿합니다. 서초구 전역을 촬영한 고해상도 항공사진은 아직 확보하지 못했습니다.

[강남역 일대 옥상](https://barmi.github.io/seocho-3d-astra/?landmark=roofs)과 [대법원 별관 옥상](https://barmi.github.io/seocho-3d-astra/?landmark=court)을 비교해 보세요. 별관 두 곳의 옥상 일부는 [2020년 사진을 투영](DATA.md#옥상-사진과-정사영상)했습니다. 건물 윤곽에 맞춰 난간을 두르고, 기계실과 실외기, 배관, 태양광 패널, 화단을 배치했습니다. 서울시 대장에 경사나 기와가 표시된 63개는 [경사지붕](DATA.md#지붕-형태)으로 표현했습니다. 설비의 종류와 위치, 사진이 없는 지붕의 색상은 추정입니다. 같은 건물을 다시 방문하면 같은 배치를 볼 수 있습니다.

## 랜드마크 가까이 보기

[GT타워](https://barmi.github.io/seocho-3d-astra/?landmark=gt-tower) · [삼성 서초사옥](https://barmi.github.io/seocho-3d-astra/?landmark=samsung) · [오페라하우스](https://barmi.github.io/seocho-3d-astra/?landmark=opera-house) · [세빛섬](https://barmi.github.io/seocho-3d-astra/?landmark=sevit)

지도 오른쪽 아래 ⓘ의 **랜드마크 가까이 보기**에서도 이동할 수 있습니다. GT타워에서 **+**를 세 번 눌러 유리 앞에 돌출된 창틀을 살펴보세요. **시점 초기화**로 건물 전체가 보이는 위치로 돌아옵니다.

| GT타워 창틀 | 세빛섬 야경 |
| --- | --- |
| ![층마다 휘어진 GT타워 유리와 금속 프레임](docs/making-of/gt-detail.jpg) | ![세빛섬의 조명과 달빛무지개분수](docs/making-of/detail-sevit-night.jpg) |

## 실행

Node.js 22.12 이상과 WebGL 2를 지원하는 브라우저를 사용합니다. 지도 데이터와 폰트는 로컬에서 읽습니다. API 키와 별도 GIS 서버는 필요 없습니다.

```sh
npm ci
npm run dev
```

| 명령 | 결과 |
| --- | --- |
| `npm run build` | 타입 검사 후 정적 웹사이트를 `dist/`에 생성합니다. GitHub Pages 등 하위 경로에서도 실행할 수 있도록 상대 경로를 씁니다. |
| `npm run preview` | 웹 빌드를 로컬에서 확인합니다. |
| `npm run offline` | 브라우저로 직접 열 수 있는 `offline/seocho-3d.html`을 만듭니다. 데이터, 폰트, Web Worker를 포함합니다. |
| `npm run landmarks` | 현재 지형과 건물 데이터를 사용해 상세 모델 7개를 재생성합니다. |
| `npm test` | 빌드와 데이터 검증 후 Playwright로 설치된 Google Chrome에서 웹 버전과 오프라인 버전을 테스트합니다. |

`dist/`와 `offline/`은 생성 결과라 Git에서 제외합니다. README용 화면을 갱신할 때는 `GALLERY=1 npm test`를 실행합니다.

## GitHub Pages 배포

`main`에 푸시하면 [GitHub Actions](.github/workflows/pages.yml)가 Node.js 24에서 `npm ci`와 `npm run build`를 실행하고 `dist/`만 배포합니다. 배포 결과는 [Actions](https://github.com/barmi/seocho-3d-astra/actions/workflows/pages.yml)에서 확인할 수 있습니다. 별도 저장소에서 배포하려면 Settings → Pages → Source에서 GitHub Actions를 선택합니다.

## 조작

- 드래그로 회전하고 우클릭 드래그 또는 Shift + 드래그로 이동합니다. 휠로 거리를 조절하고 더블클릭한 방향으로 다가갑니다.
- 터치 화면에서는 한 손가락으로 회전하고 두 손가락으로 이동하거나 확대합니다.
- 방향키로 이동하고 +와 −로 확대·축소합니다. Home 키는 선택한 장소의 시점을 복원합니다.
- 우측 상단에서 낮·노을·야경을 바꿉니다. 나침반은 북쪽을 위로 맞추고 왼쪽 아래 미니맵은 서초구 전체 보기로 전환합니다.

## 현재 위치와 방향 동기화

왼쪽 위 **현재 위치** 버튼을 누르고 브라우저의 위치 권한을 허용하면 접속한 기기의 위치를 파란 점으로 표시합니다. 이동하면 카메라가 따라갑니다. 버튼의 ± 값은 기기가 보고한 수평 위치 정확도입니다.

휴대폰에서 동작 및 방향 권한도 허용하면 기기가 가리키는 쪽이 지도 위로 오도록 회전합니다. 방위와 각도가 위치 버튼 옆에 표시되고, 미니맵 화살표는 북쪽을 기준으로 실제 방향을 가리킵니다.

- 지도를 손으로 돌리거나 북쪽 정렬 또는 자동 회전을 누르면 방향 동기화만 멈춥니다. **방향 맞춤**을 누르면 다시 시작합니다. 확대·축소 중에는 위치와 방향을 계속 따라갑니다.
- [기기 방향 센서](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent)가 절대 방위를 제공하지 않거나 권한이 없으면 위치만 동기화합니다. 주변 자기장과 기기 보정 상태에 따라 각도에 오차가 생길 수 있습니다.
- 위치 버튼을 다시 누르거나 지도 중심을 직접 이동하거나 다른 장소를 선택하면 두 동기화를 모두 중지합니다.
- 기기가 지도 범위 밖에 있으면 안내를 표시하고 추적을 종료합니다. 일시적으로 위치를 받지 못하면 이전 위치 표시를 숨기고 최대 30초간 신호 회복을 기다립니다.
- 뷰어는 좌표와 방향을 브라우저 안에서만 사용하고 저장하거나 외부로 전송하지 않습니다. 페이지를 떠나면 위치와 방향 센서 구독을 해제합니다.
- 휴대폰 등 다른 기기에서는 [Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition) 사용을 위해 HTTPS 주소로 접속합니다. 로컬 개발 시에는 localhost를 사용할 수 있습니다.
- HTTP 페이지에서 HTTPS 지도 링크를 제공하려면 빌드 전에 Git에서 제외되는 `.env.production.local`에 `VITE_LOCATION_URL`을 설정합니다. URL은 빌드 결과에 포함되므로 인증 정보는 넣지 않습니다.

## 모델의 범위와 정밀도

서울시 건축물대장과 961개 윤곽을 연결했습니다. 22개는 대장에 높이가 없어 기존 OSM 높이와 대장 층수를 함께 사용합니다. 강남역 지하상가는 지상 모델에서 제외했습니다.

서초구 경계를 기준으로 건물과 건물 부분의 중심점을 집계했습니다. 아래 수치는 메시를 구성하는 폴리곤 수로, 행정 통계의 건물 동수와는 차이가 있습니다.

| 높이에 사용한 입력 | 서초구 내부 |
| --- | ---: |
| 서울시 건축물대장의 높이 | 772 |
| 서울시 건축물대장의 지상층수와 용도별 층고 | 167 |
| OpenStreetMap의 높이 | 1,299 |
| OpenStreetMap의 층수와 용도별 층고 | 425 |
| 면적·용도에 따른 추정 또는 개별 모델링 | 9,774 |
| **합계** | **12,437** |

주변 스카이라인을 포함한 장면 전체는 건물 및 건물 부분 53,842개와 도로·보행로 구간 16,520개로 구성됩니다. 경계 밖은 원경을 위한 부분 데이터입니다. [원본 버전과 집계](public/data/sources.json)를 함께 제공합니다.

- **지표**에 2026년 5월 16일 촬영한 Sentinel-2 위성 영상과 Copernicus GLO-30 표면고도 모델을 적용했습니다. 건물의 영향을 줄이기 위해 고도를 필터링하고 한강 주변 높이를 조정했습니다. 약 10m 해상도의 위성 영상은 도로 가까이에서 흐려질 수 있습니다.
- **건물**은 실제 윤곽을 단순화해 입체화했습니다. 세빛섬, 예술의전당 오페라하우스, GT타워, 삼성 서초사옥 등의 특징적인 형태는 별도로 근사했습니다. 삼성 서초사옥 두 동에는 [Oskar Alexanderson의 사진](https://commons.wikimedia.org/wiki/File:Samsung_headquarters.jpg)을 원근 보정해 반복 매핑했습니다([CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)). 개별 사진이 없는 건물에는 [유형별 창문과 외장재](DATA.md#다른-건물의-외벽과-옥상-재질)를 적용합니다.
- **입체 디테일**은 단순한 사각형 고층 업무동의 상층부를 뒤로 물리고 옥상에 기계실과 설비를 배치합니다. 가까운 아파트에는 층별 발코니와 난간을 인스턴싱합니다. 실제 건물별 도면이 없는 경우 형태와 치수는 추정입니다.
- **유리와 금속**에는 GGX 반사와 주변 스카이라인을 담은 큐브맵을 사용합니다. 반사 이미지는 시점 중심이 950m 이상 이동하거나 시간대가 바뀔 때 갱신합니다. 근처 건물들이 공유하는 근사 반사로, 야간 창문 발광은 별도로 계산합니다.
- **거리별 모델**은 GT타워, 삼성 서초사옥 두 동, 오페라하우스, 세빛섬 세 동에 적용했습니다. 1,550m 안에서 해당 GLB를 한 번 불러옵니다. 약 970m 안으로 들어가면 입체 창틀과 지붕 디테일을 표시하고 1,100m 밖으로 나가면 기본 모델로 돌아갑니다. 로드에 실패해도 기본 모델을 유지합니다.
- **경관**은 한강의 평면 반사와 잔물결, 그림자, 대기 원근감, 창문 조명을 렌더링합니다. 수목은 영상에서 녹지를 추출해 배치했습니다. 차량, 수목, 분수 동작과 조명은 연출이며 실시간 관측값이 아닙니다.
- 원본의 시점 차이, 누락과 중복, 지형 보정으로 일부 건물·도로·교량이 실제와 다르거나 겹칠 수 있습니다. 도시 경관을 탐색하는 용도로 제작했습니다.

## 데이터와 구현

[데이터 출처와 이용 조건](DATA.md)에 원본 링크, 가공 방식과 재생성 절차를 정리했습니다. 지도 데이터의 저작자 표시와 라이선스는 코드와 별도로 적용됩니다. 의존성의 고지문은 [THIRD_PARTY.txt](public/THIRD_PARTY.txt)에 있습니다.

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Overture Maps Foundation](https://docs.overturemaps.org/attribution/) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). East Asian Buildings © [Shi et al.](https://doi.org/10.5281/zenodo.8174931) · CC BY 4.0.

Contains modified Copernicus Sentinel data 2026. Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## 거리 사진 찾아보기

[잠원동 주민센터](https://barmi.github.io/seocho-3d-astra/?photo=43683414) · [반포2동 주민센터](https://barmi.github.io/seocho-3d-astra/?photo=43683409) · [남부터미널 일대](https://barmi.github.io/seocho-3d-astra/?photo=57247348) · [사진 수집과 지도 제작 과정](docs/MAKING_OF.md#촬영-방향과-화각을-지도에서-확인하기)

왼쪽 위 **거리 사진**을 누르면 Wikimedia Commons 사진 20장을 순서대로 보거나 장소를 선택할 수 있습니다. 지도에서 황색 점은 촬영 위치, 부채꼴은 기록된 방향과 추정 수평 화각을 표시합니다. 파란 화살표는 현재 3D 시선입니다. 사진 아래에서 촬영일과 출처를 확인하세요. 촬영 시점과 카메라 센서 오차에 따라 지도의 건물과 어긋날 수 있습니다.

![잠원동 주민센터 사진과 촬영 범위를 함께 표시한 화면](docs/making-of/photo-jamwon.jpg)

사진 및 외벽 패널 © [안우석](https://commons.wikimedia.org/?curid=43683414) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). 사진을 축소하고 외벽 일부에 원근·밝기 보정을 적용했습니다.

오른쪽 아래 ⓘ에서 **거리 사진 촬영 지점**을 펼치고 점이나 목록에서 지점을 고릅니다. **3D로 이동**은 해당 위치를 지도에서 보여 주고 **Mapillary 열기**는 선택한 사진 ID로 외부 사이트를 엽니다. 33곳은 [공개 표본에서 확인한 촬영 위치](DATA.md#서초구-거리-사진-조사)입니다. 외부 링크를 열지 않으면 오프라인에서도 지점을 탐색할 수 있습니다.

[어반하이브](https://barmi.github.io/seocho-3d-astra/?landmark=hive) · [양재동 상가](https://barmi.github.io/seocho-3d-astra/?landmark=yangjae-shop) · [아리랑타워](https://barmi.github.io/seocho-3d-astra/?landmark=arirang) · [GT타워](https://barmi.github.io/seocho-3d-astra/?landmark=gt-tower)에는 [거리에서 촬영한 외벽 사진](DATA.md#거리-사진을-외벽에-매핑하는-과정)을 적용했습니다. 양재동 상가의 한 면은 사진에서 두 층의 가로 창을 자동 검출한 뒤 지도와 대조해 선택했습니다. 나머지 세 곳에는 미리 지정한 기준점을 사용했습니다.

### 거리 사진 자동 매핑

[양재동 자동 매핑 보기](https://barmi.github.io/seocho-3d-astra/?landmark=yangjae-shop) · [검출 결과와 보정 과정](docs/MAKING_OF.md#거리-사진에서-창문과-벽면-선택하기) · [재생성 및 입력 형식](DATA.md#자동-매핑-재현하기)

`npm run facades`는 OSV-5M 33장과 Wikimedia Commons 20장의 다운로드, OpenCV 검출, 건물과 벽면 선택, 원근 보정과 UV 매핑을 실행합니다. 양재동 상가와 잠원동 주민센터 사진이 자동 매핑 조건을 통과했습니다. 가림이 심하거나 위치가 모호한 경우에는 기존 재질을 유지합니다. [새 사진을 찾고 원본 EXIF에서 촬영 정보를 추출하는 방법](DATA.md#거리-사진-수집과-검증)도 제공합니다.
