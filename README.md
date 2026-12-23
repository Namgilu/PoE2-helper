<a id="top"></a>

<p align="center"><strong>한국어</strong>　·　<a href="README.en.md">English</a></p>

<h1 align="center"><img src="web/mark.svg" width="32" height="32" alt=""> 유배자 길잡이</h1>

<p align="center">
  <strong>Path of Exile 2</strong>에서 고른 스킬을 어떻게 강화할지, 장비를 바꾸면 무엇을 잃을지 확인하세요.<br>
  <code>v0.8.1</code>　Windows x64 · macOS 13 이상　|　한국어 · English
</p>

<p align="center">
  <a href="#video">사용 예시 영상</a>　·　<a href="#start">실행하기</a>　·　<a href="#example">나선 사격 공세 예시</a>　·　<a href="#gear">장비 감정</a>　·　<a href="docs/GUIDE.ko.md">상세 사용법</a>　·　<a href="docs/DEVELOPMENT.ko.md">빌드와 테스트</a>
</p>

![레벨 90 데드아이가 활로 나선 사격 공세를 사용하는 빌드 가이드. 오른쪽 위에서 언어를 선택할 수 있습니다.](preview.png)

<a id="video"></a>

## 영상으로 따라 하는 첫 빌드

[**한국어 영상 다운로드**](docs/videos/first-build.ko.mp4?raw=true) · 1분 28초 · 720p MP4 · 8.85 MB · 한국어 자막과 배경음

<details>
<summary><strong>▶ 무음 미리보기 펼치기</strong> · 나선 사격 공세 선택부터 데드아이 패시브 배분과 장화 비교까지</summary>

![활 목록에서 나선 사격 공세를 고르고 격분 충전 효과와 90레벨 데드아이 전직 경로를 확인한 뒤 장화를 비교하는 한국어 시연](docs/images/first-build.ko.webp)

`00:04` 스킬 선택　·　`00:18` 격분 충전　·　`00:33` 패시브 배분　·　`01:03` 장비 감정

</details>

> [!WARNING]
> **사용 전 확인하세요.** 유배자 길잡이는 Grinding Gear Games(GGG)의 공식 승인을 받지 않은 비공식 팬 도구입니다. 계정 제재가 없다고 보장할 수 없습니다. [GGG의 제3자 도구 정책](https://www.pathofexile.com/developer/docs)을 확인하세요.
>
> 빌드 추천, 예상 DPS와 AI 답변은 실제 게임과 다를 수 있습니다. 결과 적용은 사용자가 판단합니다. 개발자와 기여자는 관련 법령이 허용하는 범위에서 사용으로 발생한 계정 이용 제한, 아이템·게임 재화 손실, AI 서비스 이용료 등 불이익이나 손해에 대해 책임을 지지 않습니다.

<a id="start"></a>

## 처음 실행하기

**게임 실행이나 AI 계정 없이도 시작할 수 있습니다.** 이 저장소에는 소스 코드와 초기 데이터가 들어 있습니다. 정식 서명된 실행 파일은 배포하지 않습니다.

### 소스에서 바로 실행

[Go 1.24 이상](https://go.dev/dl/)과 Git이 설치된 환경에서 다음 명령을 실행하세요. 이미 저장소를 받았다면 프로젝트 폴더에서 마지막 줄만 실행하면 됩니다.

```sh
git clone https://github.com/Namgilu/PoE2-helper.git
cd PoE2-helper
go run . -offline
```

브라우저나 Edge 앱 창이 열립니다. `-offline`은 이번 실행의 자동 자료 갱신을 끕니다. 자동 갱신을 사용하려면 `go run .`으로 시작하세요. 종료할 때는 화면 아래 **앱 종료**를 누릅니다.

### 직접 빌드한 패키지가 있다면

| 환경 | 실행 방법 |
| --- | --- |
| Windows x64 | ZIP을 풀고 `ExileGuide.exe`를 실행합니다. Edge 앱 창 또는 기본 브라우저에서 열립니다. |
| macOS 13 이상 · Apple Silicon / Intel | ZIP을 풀고 `ExileGuide.app`을 엽니다. Mac 전용 단축키는 이 앱 창에서 사용할 수 있습니다. |

[패키지 빌드 방법](docs/DEVELOPMENT.ko.md#package) · [텍스트 사용 안내](사용안내.txt)

앱 오른쪽 위 **언어 메뉴**에서 한국어와 English를 전환할 수 있습니다. 선택한 언어는 다음 실행에도 유지됩니다. README의 언어 링크는 문서만 바꿉니다.

<a id="example"></a>

## 첫 빌드 연습 · 나선 사격 공세

**격분 충전을 어떻게 얻고, 소모할 때 어떤 효과가 강해질까요?** 내 빌드를 바꾸지 않고 확인할 수 있습니다.

1. **빌드 가이드 → 나선 사격 공세 예시**를 엽니다. 충전을 얻는 조건과 소모한 개수에 따른 효과를 읽어 보세요.
2. **90레벨 트리에 적용**을 누릅니다. 예시는 레벨로 얻은 89점과 추가 24점을 합한 일반 패시브 113점, 데드아이 전직 8점을 사용합니다.
3. **데드아이** 탭에서 **야욕**과 **짜릿한 추격**을 비교하세요. 야욕을 찍으면 격분 충전을 얻을 때 확률적으로 한 개를 더 얻습니다. 짜릿한 추격을 찍으면 충전을 소모할 때 효과가 두 배가 될 수 있습니다.
4. **예시 종료**를 누르면 기존 빌드로 돌아갑니다. 배분은 길잡이 안에서만 이루어집니다.

<details>
<summary><strong>데드아이 전직 트리와 추천 경로 보기</strong></summary>

![민트색으로 연결한 데드아이 전직 경로와 짜릿한 추격의 조건](docs/images/deadeye.ko.png)

</details>

직접 피해를 비교하려면 예시를 종료하고 **스킬 선택 → 활 → 나선 사격 공세**를 고른 뒤 **DPS 검증 → 실측 비교**로 이동하세요. [실측 기록표](docs/GUIDE.ko.md#worksheet)에 격분 충전을 0개, 1개, 3개 소모한 결과를 나누어 기록할 수 있습니다. 창을 닫기 전에 인쇄하거나 PDF로 저장하세요.

<a id="gear"></a>

## 새 장비로 바꿔도 될까요?

**빠른 감정 → 장화 교체 예시**를 눌러 보세요. 새 장화는 이동 속도와 최대 생명력을 높여 주지만, 기존 장화를 벗으면 새 장화를 착용하기에는 **민첩이 13 부족**합니다. 화염 저항도 목표보다 27%p 낮아집니다.

![장화 비교 결과. 민첩과 화염 저항 부족분을 먼저 보여 주고 아래에 얻는 옵션을 표시합니다.](docs/images/boots.ko.png)

실제 장비는 한글 또는 영문 설명을 붙여넣으세요. **현재 장비로 등록**하면 같은 부위의 새 후보와 비교할 수 있습니다. 거래 시세는 평가하지 않습니다.

<details>
<summary><strong>복사 후 단축키로 감정하기</strong> · 기본값은 꺼짐</summary>

**빠른 감정**에서 키를 고르고 **단축키 켜기**를 누릅니다. 장비 설명을 직접 복사한 뒤 선택한 키를 누르세요.

| 환경 | 기본 감정 키 | 다른 방법 |
| --- | --- | --- |
| Windows | <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>G</kbd> | PoE 2 창이 앞에 있으면 아이템 위에서 직접 누른 <kbd>Ctrl</kbd> + <kbd>C</kbd>로도 감정할 수 있습니다. |
| Mac 앱 | <kbd>⌥</kbd> + <kbd>⇧</kbd> + <kbd>G</kbd> | 키보드 설정에 따라 기능 키를 쓸 때 <kbd>Fn</kbd>이 필요할 수 있습니다. |

두 환경 모두 <kbd>F9</kbd> 또는 <kbd>F10</kbd>을 대신 선택할 수 있습니다. 감정 키는 다른 앱에서도 동작하므로 사용 후 꺼 두세요. 단축키를 직접 누를 때마다 클립보드 텍스트를 최대 한 번 읽습니다.

[인식 조건과 단축키 문제 해결](docs/GUIDE.ko.md#gear)

</details>

## 필요한 기능 찾기

| 이런 점이 궁금하다면 | 열어 볼 화면 |
| --- | --- |
| 내 스킬에 맞는 보조 젬과 정신력 젬은 무엇인가요? | [빌드 가이드 · 발동 조건과 젬 조합](docs/GUIDE.ko.md#build) |
| 남은 포인트로 어느 노드까지 갈 수 있나요? | [패시브 트리 · 일반 및 전직 배분](docs/GUIDE.ko.md#tree) |
| 어느 액트 보상을 놓쳤고 다음에 무엇을 올려야 하나요? | [성장 플래너 · 보상, 진단, 제작, 시뮬레이션](docs/GUIDE.ko.md#planner) |
| 사냥과 보스전에서 무기나 노드를 바꾸면 어떻게 되나요? | [DPS 검증 · 장비와 패시브 비교](docs/GUIDE.ko.md#dps) |
| AI가 추천한 이유를 읽고 결과를 다시 쓸 수 있나요? | [AI 분석 · 제공사 설정과 저장본](docs/GUIDE.ko.md#ai) |
| 패치가 내 스킬이나 장비에 영향을 주었나요? | [게임 도감과 패치 확인](docs/GUIDE.ko.md#data) |

## 데이터와 개인정보

- **내장 자료**　스킬 젬 231개 · 보조 젬 484개 · 정신력 젬 60개 · 직업 10개 · 전직 27개. 초기 자료는 패시브 트리 `1.0.0 preview`와 RePoE `1.0.0.5.3` 기준입니다. 현재 버전은 **자료 출처**에서 확인하세요.
- **자료 갱신**　자동 갱신을 켜 두면 실행 중 6시간마다 공개 버전을 확인합니다. 검증 실패 시 기존 자료를 유지합니다. 패치 직후에는 게임 내 설명을 우선하세요.
- **게임과의 분리**　게임에 입력을 보내거나 게임 메모리·파일·화면·로그를 읽지 않습니다. 장비 비교에 붙여넣은 설명과 실측 기록은 현재 창에서만 유지합니다.
- **선택형 AI**　OpenAI, Google Gemini, Anthropic Claude, Ollama를 지원합니다. 자동 분석은 기본적으로 꺼져 있습니다. 외부 요청에는 비용이 들 수 있습니다. API 키는 창을 닫으면 지워지고 젬 분석 결과는 언어별로 기기에 저장됩니다.

[저장 위치와 전송 범위](docs/GUIDE.ko.md#privacy) · [언어 팩 추가](LOCALIZATION.md) · [개발 및 검증](docs/DEVELOPMENT.ko.md)

## 라이선스

직접 작성한 소스 코드에만 [Apache License 2.0](LICENSE)을 적용합니다. 게임 데이터와 원문·번역·가공물, 외부 소프트웨어, 이미지, 상표, 문서 등은 제외합니다. 코드 안에 포함된 외부 콘텐츠에도 해당 자료의 이용 조건이 적용됩니다. [외부 자료별 라이선스](THIRD_PARTY_LICENSES.md)와 [출처 및 권리 고지](NOTICE.txt)를 확인하세요.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

[맨 위로](#top) · [English README](README.en.md)
