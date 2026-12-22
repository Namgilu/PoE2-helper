# 언어 팩 추가하기

웹 화면, Go 서버, Mac 패키징 스크립트가 함께 읽는 언어 목록은 [web/locales/index.json](web/locales/index.json)입니다. 번역은 표시 단계에서만 적용합니다. 게임 데이터의 ID, 수치, 규칙과 폼의 실제 값은 원래 형식을 유지합니다.

## JSON으로 시작하기

예를 들어 프랑스어를 추가하려면 목록에 다음 객체를 추가합니다. `fr`은 예시이며 현재 배포 언어는 한국어와 영어입니다.

```json
{"code":"fr","label":"Français","format":"json","answerLanguage":"French","quickHeading":"Exile Guide · Équipement","database":"us","fallback":"en"}
```

1. `web/locales/fr/messages.json`에 한국어 원문과 대응하는 번역을 넣습니다. 키는 표시 문자열의 양끝 공백을 제외한 텍스트입니다. HTML은 사용하지 않습니다. 번역이 없는 키는 영어, 한국어 순으로 찾습니다.

   ```json
   {
     "빌드 가이드": "Guide de personnage",
     "스킬 선택": "Choisir une compétence",
     "언어 선택": "Langue"
   }
   ```

2. Mac 메뉴와 안내를 바꾸려면 `web/locales/fr/native.json`에 [영어 파일](web/locales/en/native.json)과 같은 키로 번역할 항목만 추가합니다. 단축키 자리의 `{key}`는 유지합니다. Windows 알림 제목은 `quickHeading`을 사용합니다.
3. `code`에는 BCP 47 언어 태그를, `label`에는 해당 언어로 쓴 이름을 넣습니다. `answerLanguage`는 AI 답변 언어, `database`는 실제 지원되는 PoE2DB 언어 경로입니다. 오른쪽에서 왼쪽으로 쓰는 언어에는 `"dir":"rtl"`을 지정하고 레이아웃을 확인하세요. 대체 언어 연결은 순환 없이 `ko`에서 끝나야 합니다.
4. `go test ./...`와 `node --test scripts/*.test.mjs`를 실행한 뒤 앱을 다시 빌드합니다. 실행 파일에 언어 파일을 함께 넣으므로 별도 번역 서버가 필요하지 않습니다. 새 언어를 선택하고 다시 실행해 선택이 유지되는지 확인합니다.

## 게임 데이터와 동적 문구

- 수량, 복수형 또는 게임 데이터에 따라 문구를 조합하려면 `format`을 생략하고 `web/locales/<code>/index.js`에서 `createPack(catalog)`을 내보냅니다. [영어 팩](web/locales/en/index.js)이 예시입니다. 반환 객체의 `translate(text, entryId)`에서 모르는 문구에는 원문 또는 `undefined`를 반환해야 대체 언어가 적용됩니다. `examples`에는 비교용 예시 텍스트를 넣을 수 있습니다.
- 사용자가 붙인 장비, 질문, 기록과 제공사 원문은 번역하지 않습니다. 새 원문 표시 영역에는 `data-original`을 사용합니다. 이름이 같은 게임 항목은 `data-entry`에 ID를 넣어 구별합니다.
- 영문 젬 설명은 `catalog.go`의 RePoE 수집 단계에서 만듭니다. 장비는 `python3 scripts/english_items.py --download`로 영문 공개 목록을 받아 ID와 수치를 대조해 `items.js`를 만듭니다. 캐시만 쓸 때는 `--download`를 생략합니다. 변경된 효과와 수동 번역은 배포 전에 별도로 확인합니다.
- UI 언어를 추가해도 복사한 아이템의 형식을 새로 인식하지는 않습니다. 새 아이템 언어는 별도 파서와 테스트가 필요합니다.
- 브라우저 통합 검사는 임시 오프라인 서버와 Playwright를 사용합니다. `go run . -temporary -no-open -offline`으로 서버를 시작하고 `node scripts/english-smoke.cjs <출력된 로컬 URL>`을 실행합니다. 검사 종료 시 임시 서버도 닫습니다.
