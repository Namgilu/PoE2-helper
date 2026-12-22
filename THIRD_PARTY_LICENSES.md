# 유배자 길잡이의 코드와 외부 자료

## 적용 범위

저작권자 Namgilu 및 프로젝트 기여자는 각자 권한을 가진 직접 작성한 소스 코드를 [Apache License 2.0](LICENSE)으로 배포합니다. 원문 라이선스와 저작권 고지는 [LICENSE](LICENSE)와 [NOTICE.txt](NOTICE.txt)에 있습니다.

**Only original source code contributed to PoE2-helper is licensed under Apache-2.0.** Third-party software and materials retain their own terms. Game content, source-derived translations and adaptations, images, trademarks and other non-code material are excluded from this grant, regardless of file type or packaging. No permission to redistribute another party’s material is granted by this project.

| 대상 | 범위와 조건 |
| --- | --- |
| 자체 소스 코드 | Go 서버, Swift 앱, 화면과 스타일, 빌드 추천 및 DPS 계산 알고리즘, 데이터 처리 로직, 빌드·테스트 스크립트의 자체 구현 부분에 Apache-2.0을 적용합니다. |
| 데이터와 콘텐츠 | `web/data/catalog.json`, `scripts/snapshot.json`의 수집 기록, `web/locales/en/items.js`의 장비 문구, 게임에서 가져온 이름·설명·수치와 그 번역 또는 가공물은 이 프로젝트의 Apache-2.0 허가에서 제외합니다. |
| 코드와 자료가 함께 있는 파일 | `web/locales/en/skills.js`, `web/guide.js`, `web/skill-rules.js`, `web/planner.js`와 테스트 예시 등에서는 출처 자료를 처리하는 자체 코드에만 허가가 적용됩니다. 외부 원문·표·번역에는 해당 자료의 조건이 계속 적용됩니다. |
| 그 밖의 자료 | `web/atlas.png`, `web/mark.svg`, `assets/AppIcon.png`, `preview.png` 등 시각 자료와 문서·영상·상표의 사용 권한은 별도로 확인하세요. |

## 게임 데이터 및 참고 자료

### Grinding Gear Games (GGG)

Path of Exile 2의 게임 콘텐츠와 명칭·상표 등에 대한 권리는 GGG 및 해당 권리자에게 있습니다. [이용약관 제4·6·7조](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy)와 [개발자 정책](https://www.pathofexile.com/developer/docs)을 확인하세요. GGG가 부여하는 일반 사용 허가는 개인적·비상업적 이용을 전제로 합니다. 공개 배포나 상업적 이용 권한이 필요하면 해당 용도에 대한 허용 근거를 별도로 확인하세요.

GGG가 [공식 데이터 내보내기](https://www.pathofexile.com/developer/docs/data)에서 안내하는 [PoE 2 패시브 트리](https://github.com/grindinggear/poe2-skilltree-export)로 일반·전직 노드와 연결 정보를 구성했습니다. 표시를 위해 좌표와 텍스트를 정리하고 필요한 노드를 선별했습니다. 공식 트리의 공개 여부만으로 다른 게임 데이터의 재배포 권한을 판단할 수 없습니다.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

### RePoE fork

[RePoE의 라이선스](https://github.com/repoe-fork/repoe/blob/master/LICENSE.md)는 소프트웨어의 MIT 조건과 생성된 데이터의 이용 조건을 구분합니다. MIT 저작권 및 허가 고지 전문과 생성 데이터에 관한 원문은 [NOTICE.txt](NOTICE.txt)에 보존했습니다.

이 앱은 [RePoE 공개 데이터](https://repoe-fork.github.io/poe2/)의 영문 이름, 젬 설명, 레벨별 효과·소모량과 장비 식별 정보 등을 연결하고 표기를 정리합니다. 생성 데이터에는 GGG의 이용약관이 적용됩니다.

### PoE2DB 및 위키 기여자

[PoE2DB의 권리 안내](https://poe2db.tw/us/General_disclaimer)에 따라 별도 표시가 없는 위키 콘텐츠에는 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)이 적용됩니다. 해당 위키 자료를 재사용할 때에는 출처·저작자·라이선스를 표시하고 변경 사항을 밝히며 비영리 및 동일조건변경허락 요건을 지켜야 합니다. 이 프로젝트가 가공한 해당 위키 콘텐츠도 같은 조건으로 제공합니다. GGG의 게임 원문과 별도 권리가 있는 자료는 구분해야 합니다.

PoE2DB 및 해당 위키 기여자의 자료 중 젬·장비·패시브 등의 항목을 선별하고 표시 형식을 정리했습니다. 장비 ID와 수치를 대조해 영어 문구를 연결했고 일부는 한국어에서 번역했습니다. 문서별 출처와 참고 링크는 [NOTICE.txt](NOTICE.txt)에 있습니다.

### 해설 및 계산 참고 자료

캠페인 보상, 제작 및 DPS 설명에 참고한 Timesaver, GamesNews, MGN, PoE2DB와 Path of Building Community의 자료는 [NOTICE.txt](NOTICE.txt)에 구분해 기록했습니다. 링크는 각 자료를 직접 이용하거나 재배포할 수 있는 권리를 부여하지 않습니다.

## 패키지 및 갱신 자료

- 실행 파일에는 화면 코드와 초기 게임 자료가 함께 들어갑니다. 자료의 이용 조건은 소스, 실행 파일, 앱이 갱신한 자료에서도 각각 유지됩니다.
- Windows ZIP과 소스 ZIP의 루트, Mac 앱의 `Contents/Resources`에 `LICENSE`, `NOTICE.txt`, `THIRD_PARTY_LICENSES.md`를 포함합니다. 코드나 자료를 다시 배포할 때에는 해당 범위의 라이선스·고지를 보존하고 변경 표시 요건을 확인하세요.
- 앱의 ‘자료 출처’에서 현재 게임 자료의 버전을 볼 수 있습니다. `scripts/snapshot.json`은 초기 카탈로그 수집 정보를 기록합니다.

## Go 런타임과 표준 라이브러리

Windows 및 Mac 실행 파일에 링크되는 Go 런타임, 표준 라이브러리 및 Go 배포본에 포함된 `golang.org/x/crypto`, `x/net`, `x/sys`, `x/text` 패키지의 [BSD 3-Clause 고지](https://go.dev/LICENSE)를 아래에 수록합니다.

```text
Copyright 2009 The Go Authors.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google LLC nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

```
