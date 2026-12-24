[← README](../README.md) · **한국어** · [English](DEVELOPMENT.en.md)

# 빌드와 테스트

저장소 루트에서 명령을 실행하세요. 게임 클라이언트와 AI 계정은 필요하지 않습니다.

| 작업 | 준비물 |
| --- | --- |
| 기본 화면 실행 | Go 1.24 이상. 웹 파일과 초기 카탈로그가 실행 파일에 포함됩니다. |
| 로직 테스트 및 Windows x64 패키지 | Go, Node.js 22.18 이상. 패키지 제작에는 Python 3도 필요합니다. |
| Mac 유니버설 앱 | macOS, Go, Python 3, Swift와 WebKit SDK를 포함한 Xcode 명령줄 개발 도구 |
| 브라우저 통합 검사 | Node.js에서 `require('playwright')`가 가능해야 하며 Chrome이 필요합니다. |

[로컬 실행](#run) · [패키지 만들기](#package) · [테스트](#tests) · [자료 재생성](#catalog) · [코드 위치](#source)

<a id="run"></a>

## 임시 프로필로 실행

```sh
go run . -temporary -no-open -offline
```

터미널에 표시된 `http://127.0.0.1:포트/`를 브라우저로 여세요. **앱 종료**를 누르면 임시 서버가 종료됩니다. 위 명령의 각 옵션은 독립적으로 사용할 수 있습니다.

| 옵션 | 동작 |
| --- | --- |
| `-temporary` | 기존 프로필과 분리된 임시 폴더를 사용합니다. |
| `-no-open` | 브라우저를 자동으로 열지 않고 유휴 종료도 끕니다. |
| `-offline` | 이번 실행의 예약 갱신을 끕니다. 링크 열기, 수동 확인과 AI 요청까지 차단하는 옵션은 아닙니다. |

일상적으로 사용할 때는 `go run .`으로 열면 됩니다. Mac의 전역 감정 키와 앱 메뉴는 아래에서 빌드한 전용 앱에서 확인하세요.

<a id="package"></a>

## 패키지 만들기

**Windows x64**용 실행 파일과 ZIP을 만들려면 다음 명령을 실행하세요. Go 테스트와 정적 검사, Node.js 테스트를 통과한 뒤 Windows 대상으로 교차 빌드합니다.

```sh
python3 scripts/package_windows.py
```

**macOS**에서 다음 명령으로 Apple Silicon과 Intel용 실행 파일을 하나의 앱으로 묶고 임시 오프라인 프로필에서 WebKit 자체 검사를 실행하세요.

```sh
python3 scripts/package_mac.py
dist/ExileGuide.app/Contents/MacOS/ExileGuide --self-test
```

두 패키지를 모두 준비한 뒤 소스 ZIP과 체크섬 목록을 만들 수 있습니다. Mac에서는 아래와 같이 확인합니다.

```sh
python3 scripts/release.py
(cd dist && shasum -a 256 -c SHA256SUMS.txt)
```

| `dist/` 산출물 | 내용 |
| --- | --- |
| `ExileGuide.exe`, `ExileGuide-Windows-x64.zip` | Windows 실행 파일과 안내 문서가 포함된 패키지 |
| `ExileGuide.app`, `ExileGuide-macOS-universal.zip` | Mac 앱과 압축본 |
| `ExileGuide-Source.zip` | 소스, 한영 README·가이드, 화면 이미지와 초기 게임 자료 |
| `SHA256SUMS.txt` | 위 ZIP 3개와 Windows 실행 파일의 해시 |

Windows 실행 파일은 미서명이며 Mac 앱은 로컬 임시 서명 상태로 Apple 공증을 받지 않았습니다. 체크섬은 파일 일치 확인에 쓰입니다. 각 패키지의 `LICENSE`, `NOTICE.txt`, `THIRD_PARTY_LICENSES.md`는 빌드 시 원본과 대조합니다. 공개 배포 전 [외부 자료의 이용 조건](../THIRD_PARTY_LICENSES.md)을 확인하세요.

<a id="tests"></a>

## 테스트

```sh
go test ./...
go vet ./...
node --test scripts/*.test.mjs
node scripts/check-builds.mjs
node scripts/check-damage.mjs
node scripts/check-tags.mjs
```

`check-tags.mjs`는 미검토 젬을 포함해 스킬 젬의 원본 분류와 검색 가능한 태그를 대조합니다. 별도 카탈로그 JSON 경로도 인수로 받을 수 있습니다. 누락이 있으면 태그와 젬을 출력하고 종료 코드 1을 반환합니다. 보조 젬과 정신력 젬의 전용 분류는 검사에서 제외됩니다.

`check-builds.mjs`는 스킬 젬 231개에 직업·전직·목표를 바꿔 적용하고 일반 113점 및 전직 8점의 경로를 검사합니다. `check-damage.mjs`는 합성 무기와 적을 사용해 수치, 보조 젬 및 조건별 계산을 확인합니다. 실제 캐릭터의 DPS 오차는 [실측 기록표](GUIDE.ko.md#worksheet)에서 별도로 비교하세요.

### 브라우저 검사

각 검사마다 [새 임시 서버](#run)를 실행하세요. 스크립트가 끝나면 해당 서버도 닫힙니다. 아래 예시에서 주소는 터미널에 출력된 값으로 바꾸세요.

```sh
node scripts/english-smoke.cjs http://127.0.0.1:12345/
```

| `scripts/` 파일 | 확인 범위 |
| --- | --- |
| `smoke.cjs` | 홈 화면, 도감, 패시브와 플래너 |
| `finder-smoke.cjs` | 태그 분류, 한영 검색, 효과 조건과 고유 아이템 고정 |
| `tag-audit-smoke.cjs` | 가상 패치의 미등록 태그, 경고, 도감 연결 및 복구 |
| `english-smoke.cjs` | 한영 전환 및 재시작, 입력 보존, 좁은 화면, 일부만 번역한 언어 팩의 대체 언어 |
| `build-smoke.cjs` | 빌드 복원, 정신력 부족, 장비 비교 및 패시브 배분 |
| `dps-smoke.cjs` | 사냥과 보스전 설정 전환, 무기 비교, 실측값 |
| `volley-sheet-smoke.cjs` | 충전별 배율, 오차, 입력 분리, 초기화, 인쇄 배치 |
| `quick-gear-smoke.cjs` | 모의 운영체제 이벤트를 통한 단축키 켜기·끄기와 장비 판정 |

모의 AI 제공사를 사용한 젬 분석은 `GEM_BROWSER_TEST=1 go test -count=1 -run TestGemBrowser`로 검사합니다. 매번 새로 분석하는지, 기존 결과를 재사용하거나 삭제하는지 확인합니다. Apple Silicon Mac과 Chrome에서 주요 흐름을 확인했습니다. Windows와 Intel Mac의 실제 동작, 실계정 AI, 실제 게임의 단축키와 독점 전체 화면, 제재 여부는 이 테스트로 검증하지 않습니다.

<a id="catalog"></a>

## 카탈로그 재생성

일반 빌드에는 필요하지 않습니다. 아래 작업은 외부 출처에 접속하거나 저장소의 자료를 다시 씁니다. 먼저 자료의 이용 조건을 확인하세요.

1. `python3 scripts/sources.py --refresh`로 공개 목록을 `.cache/`에 받습니다. Python 3와 curl이 필요합니다.
2. `python3 scripts/catalog.py`로 고정된 버전의 `web/data/catalog.json` 및 `scripts/snapshot.json`을 재생성합니다. 후자에는 수집 주소와 SHA-256이 담깁니다. 버전이 다르면 스크립트가 중단됩니다.
3. `python3 scripts/english_items.py --download`로 영문 장비 문구를 대조합니다. 캐시만 사용할 때는 `--download`를 생략하세요.
4. 새 패치에서는 이름·ID 연결, 수치, 제외 조건과 수동 추천을 검토하고 버전 기준을 갱신한 후 테스트를 다시 실행하세요.

공개 출처와 전체 대조가 필요한 경우에만 `EXILE_LIVE_TEST=1 go test -run '^TestLiveUpdate$' -v -count=1`을 실행합니다. 임시 폴더를 사용하며 네트워크에 접속합니다.

<a id="source"></a>

## 코드 위치

| 영역 | 주요 파일 |
| --- | --- |
| 로컬 서비스와 Mac 앱 | [main.go](../main.go), [macos/main.swift](../macos/main.swift) |
| 다국어 표시 | [언어 팩 추가 방법](../LOCALIZATION.md), [언어 목록](../web/locales/index.json), [web/i18n.js](../web/i18n.js) |
| 패치 및 자료 검증 | `update.go`, `catalog.go`, `validation.go`, `ascendancy.go`, `spirit.go`, `gear_affixes.go` |
| 젬과 패시브 | `web/build-guide.js`, `web/skill-rules.js`, `web/gem-planner.js`, `web/gems.js`, `web/ascendancy.js`, `web/tree-ui.js`, `web/optimizer.js` |
| 장비와 성장 | `web/gear-plan.js`, `web/quick-assess.js`, `quick_gear*.go`, `web/planner.js`, `web/planner-ui.js` |
| 피해와 연계 효과 | `damage_data.go`, `web/damage-data.js`, `web/dps.js`, `web/dps-mods.js`, `web/charge-mods.js`, `web/synergy.js`, `web/dps-ui.js` |
| AI 요청과 저장 | `ai.go`, `gem_context.go`, `gem_analysis.go`, `web/gem-ai.js` |

[한국어 README](../README.md) · [상세 사용법](GUIDE.ko.md) · [English](DEVELOPMENT.en.md)
