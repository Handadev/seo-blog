# 개발 태스크 — 기능 확장 (M9~M18)

> [← tasks.md 인덱스](../tasks.md) · 상위 [base_concept](../base_concept.md)(SSOT) · 결정 로그 [spec/README](../spec/README.md)
> 기능 확장 단계 — 멀티브랜드·에디터 내부링크·이미지 포맷·텍스트 서식·미디어 라이브러리·orphan GC·다크테마·사이트 설명·미디어 북마크·이미지 리사이즈. **전부 완료.** 표기 규약은 [tasks.md](../tasks.md) §0 참조.

---

## M9 — 멀티브랜드 / 화이트라벨  ✅ 구현 완료(2026-06-14, `feat/m9-multibrand`)

> 목표: **하나의 코드베이스로 도메인마다 다른 브랜드·테마의 사이트를 양산**. 신규 도메인 = "새 인스턴스 배포(.env) + 관리자 초기 설정(테마·브랜드)"만으로(코드 수정 0).
> **운영 모델: 인스턴스당 1사이트 1DB (코드 1벌 · N배포)** — 멀티테넌시 아님.
> 토대(테마·홈 구성·콘텐츠·설정)는 이미 `site_setting`+DB+UI 기반 → 인스턴스(DB) 분리만으로 자동 분리. 본 마일스톤은 **남은 하드코딩 동적화 + 배포 파라미터화**.
> 검증: 백엔드 225 tests green · 프론트 next build green · `docker compose config` 통과. team(백엔드/프론트/배포 3워커) + 독립 code-review 후 fix 반영.

### M9.1 브랜드 설정 — 사이트명·로고·파비콘 동적화 — L ⭐ ✅
- **백엔드**: `site_setting` 허용키에 `branding` 추가(MANAGED_KEYS·PUBLIC_KEYS) — `BrandingConfig{nameKo(필수),nameEn?,logoMode(monogram|image),monogram(1~2자),logoUrl?,faviconUrl?}`. 검증: nameKo 필수·logoMode enum·monogram 길이·**logoUrl/faviconUrl은 `/uploads/`만(base64·외부 URL 422)**·image모드 시 logoUrl 필수. 공개 `GET /api/settings` 노출, 변경 시 invalidateAll.
- **프론트(공개)**: `lib/site.ts` SITE_NAME 동기상수 폐기 → `getSiteBranding/getSiteName`(비동기, `settings` 태그 캐시 공유·graceful fallback). 모든 generateMetadata·sitemap·rss·layout·헤더(Brand)·푸터·JSON-LD·관리자 셸·로그인이 동적 브랜드 사용. SITE_URL은 환경변수 유지. 파비콘은 `branding.faviconUrl`(없으면 정적 폴백).
- **프론트(관리자)**: 사이트 설정에 브랜드 탭(모노그램 1~2자·이미지 로고 드롭존·파비콘 업로드/다운로드/canvas 생성). 이미지는 M6 uploadImage 재사용(URL, base64 금지). 레퍼런스 `doc/reference/admin/{settings.html,branding-settings.js,admin.js}` 이식.
- **AC**: [x] 사이트명 변경→관리자+공개 전 페이지·메타·OG·title·파비콘 반영(서버 영속) · [x] 모노그램 변경·파비콘 다운로드 · [x] 로고/파비콘 이미지 업로드·다운로드 · [x] 업로드 URL(base64 미저장)·전체 무효화·SUPER_ADMIN

### M9.2 사업자정보·법적 페이지 동적화 — M ✅
- **백엔드**: `site_setting` `business_info` 키 — `BusinessInfo{companyName,ceo,bizRegNo,address,email(필수 5), mailOrderNo?,phone?,privacyOfficer?(선택)}`. 핵심 5필드 non-blank 검증(422).
- **프론트**: `lib/site-constants.ts` BUSINESS_INFO 폐기 → `formatBusinessInfo/copyrightOf` 동적 헬퍼. 푸터·법적페이지(privacy 개인정보보호책임자·이메일, contact 이메일, terms 도메인, about/affiliate 사이트명) 동적화. 관리자 사업자 탭 신규.
- **AC**: [x] 사업자정보 변경→푸터·법적페이지 반영(코드 수정 0) · [x] 신규 사이트 자기 사업자정보 표기

### M9.3 멀티 인스턴스 배포 파라미터화 — M ✅
- **작업**: docker-compose 컨테이너명(`${INSTANCE:-wowinfo}-pg/be/fe`)·네트워크·볼륨(COMPOSE_PROJECT_NAME prefix)·포트(`${PG_PORT:-5432}` 등)·업로드 경로·**DB host 자동 정합**(R2DBC/JDBC URL을 `${INSTANCE}-pg`로 compose 조립 — footgun 제거) 변수화. 기본값으로 단일 배포 회귀 0. `.env.example` 인스턴스 변수 + deploy/README 신규 사이트 부트스트랩 절차(§7). V2 시드는 불변(checksum) → 신규 사이트는 관리자 UI로 카테고리 교체(문서 안내).
- **AC**: [x] 같은 서버에 2사이트 동시 구동 충돌 0(wowinfo/brand2 시뮬레이션) · [x] 신규 사이트 .env만으로 부팅

### M9.4 [검증] 신규 브랜드 사이트 부트스트랩 1회 — S
- **작업**: 실제 더미 도메인(또는 로컬 2번째 인스턴스)으로 코드 동일·.env+관리자 설정만 다른 사이트를 띄워 독립 반영·무간섭 확인.
- **AC**: [ ] 2개 브랜드 사이트 코드 변경 없이 독립 운영(실배포 검증 — 운영자 수행) · [ ] 부트스트랩 절차 재현

---

## M10 — 에디터 내부 글 링크 (발행 글 검색·삽입)  ✅ 구현 완료(2026-06-14, `feat/m10-editor-postlink`)

> 목표: 에디터에서 **내가 발행한 글을 검색해 내부 링크로 삽입** — 두 방법 다 제공. ① 툴바 "내 글" 버튼→검색 모달, ② 본문에서 `[[` 입력→캐럿 인라인 팝업(노션/워드프레스 스타일).
> 레퍼런스 프로토타입 `doc/reference/admin/editor.html`(두 방법·키보드/마우스 UX·캐럿 보존·팝업 위치계산 완비 — contenteditable 데모)이 출처. 실제는 **TipTap `@tiptap/suggestion` + `insertContent`/`setLink`**로 동일 UX 구현(프로토타입 주석에 명시). 검색은 기존 `GET /api/admin/posts?q=`(M6 T6.10) 재사용.

### M10.1 백엔드 — 살균 정합 + 발행글 검색 — S
- **작업**: `HtmlSanitizer.ALLOWED_A_CLASSES`에 `"post-link"` 추가(내부 링크 class 보존 — 현재 `{"btn"}`만이라 발행 시 class 제거됨, M6-FE-3 정합 패턴). 내부 상대경로 href(`/posts/{slug}`)는 이미 허용(`isAllowedLinkHref`의 `startsWith("/")`) — 확인만. 검색은 기존 `GET /api/admin/posts?q=&status=PUBLISHED`(발행글만) 재사용 — 추가 엔드포인트 불필요, 필터 동작 확인.
- **AC**: [x] `a.post-link` 살균 통과(class·상대경로 href 보존) · [x] XSS 페이로드(post-link 위장한 javascript: 등)는 여전히 차단 · [x] 발행글 검색 필터

### M10.2 프론트 — TipTap suggestion + 툴바 모달 + 내부링크 노드 — M
- **작업**: `@tiptap/suggestion` 의존성 추가. ① 툴바 "내 글" 버튼 → 검색 모달(`postsApi.list({q, status:PUBLISHED})`, 키보드 ↑↓↵Esc·마우스·최근발행순·썸네일·메타). ② `[[` 트리거 suggestion(캐럿 위치 팝업, 디바운스 검색·키보드 내비·선택 삽입·외부클릭/스크롤 닫기). 삽입 결과는 **내부 링크 `<a class="post-link" href="/posts/{slug}" data-internal>제목</a>`**(TipTap Link 확장 또는 커스텀 마크). 공개 `.prose`에 `a.post-link` 스타일 추가(WYSIWYG 일치 — M6-FE-3 패턴). 레퍼런스 `editor.html` 마크업·인터랙션 이식.
- **참조**: `doc/reference/admin/editor.html`(프로토타입), M6 에디터(`components/admin/editor/{BodyEditor,nodes,EditorModals}.tsx`), api-spec §5.1.4(글 검색).
- **AC**: [x] 툴바 버튼·`[[` 두 방법으로 발행글 검색·삽입 · [x] 발행 후 공개 상세에서 내부 링크 정상 렌더(살균 후 class·href 보존) · [x] WYSIWYG(에디터↔공개 동일 스타일)

### M10.3 [검증] — S
- **작업**: 기사에 두 방법으로 내부 링크 삽입→발행→공개 상세에서 링크 클릭→대상 글 이동 확인. 살균 회귀(post-link 보존·XSS 차단) 테스트.
- **AC**: [ ] 두 방법 E2E · [ ] 살균 정합 테스트 그린

---

## M11 — 이미지 저장 포맷 선택 (auto · webp · avif · original)  ✅ 구현 완료(2026-06-15, `feat/m11-image-format`)

> 목표: 프로토타입(`doc/reference/admin/editor.html`)에 **설계만 하고 미구현**이던 "저장 포맷 override 토글 + 사이트 기본값"을 실제 구현. 핵심은 백엔드 **AVIF 인코더 도입**(scrimage엔 avif 없음 → 네이티브 `avifenc`).
> 현재 상태: 백엔드는 webp 단일 고정(`ImageProcessingService` `WebpWriter`), 프론트엔 포맷 토글 없음. 프로토타입 모달엔 `자동/WebP/AVIF/원본` 세그먼트 + "기본 포맷은 사이트 설정 › 미디어를 따름" 힌트 존재.
> **결정(README 결정 로그 동기화)**:
> - **M11-1 AVIF 인코더 = 네이티브 `avifenc`**: scrimage-webp가 cwebp를 subprocess로 호출하는 패턴과 동일. scrimage 디코드/리사이즈 → 임시 PNG → `avifenc`. 런타임 Alpine에 `libavif-apps` 추가(검증: temurin:25-jre-alpine[3.23]에서 `avifenc 1.3.0`/aom 동작). 순수 Java avif 인코더 부재로 이 경로 채택.
> - **M11-2 포맷 의미**: `auto`=사이트 기본값(`media.default_format`) 따름 · `webp`=thumb/body/large WebP(현행) · `avif`=동일 3종 AVIF · `original`=재인코딩·리사이즈 없이 원본 1건 저장(투명 PNG·애니 예외용, 기존 애니GIF 경로 재사용).
> - **M11-3 소셜 호환(D3 확정)**: 포맷 토글은 **본문 에디터 이미지에만**. **커버/OG(`ImagePicker`)는 webp 고정**(카카오·페북 등 OG 스크래퍼 avif/webp 미지원 위험 차단). 커버 업로드 경로 변경 없음.
> - **M11-4 사이트 기본값**: `media.default_format` 키는 `MANAGED_KEYS`에만(관리자 전용, 공개 불필요). 기본값 `"webp"`(V2 checksum 불변 → 코드 fallback으로 부재 시 webp).

### M11.1 백엔드 — AVIF 인코더 + 포맷 분기 파이프라인 — L ⭐
- **작업**: `AvifEncoder`(신규, `ImmutableImage+품질/speed→byte[]`, 임시 PNG→`ProcessBuilder("avifenc",...)`, 타임아웃·stderr 가드·임시파일 정리, boundedElastic). `ImageProcessingService.process(bytes,size,TargetFormat)` 시그니처 추가 — webp/avif/original 분기(검증·EXIF제거·폭탄가드 공통 유지). `AdminUploadController` multipart `format` 필드 수신 → `auto`면 설정 기본값 해석. `ProcessedImage.Variant.ext`가 avif면 `.avif` key 저장(StorageService 무변경). `backend/Dockerfile` 런타임 `apk add --no-cache libavif-apps`. config `app.upload.avif.{quality,speed}`·avifenc 경로.
- **AC**: [x] webp/avif/original 3분기 저장 동작 · [x] avif 결과 매직바이트 검증(`Assumptions` 게이팅) · [x] 잘못된 format 422 · [x] 기존 webp 회귀 0 · [x] Docker 런타임 avifenc 가용(libavif-apps)

### M11.2 백엔드 — 사이트 기본 포맷 설정 키 — S
- **작업**: `SettingsAdminService`(KEY_MEDIA_FORMAT="media.default_format", MANAGED_KEYS 등록, assemble/updateSettings, `validateMediaFormat`(webp/avif만 허용 — 사이트 기본값엔 auto/original 제외)). `SiteSettingsDto`에 `mediaDefaultFormat` 필드. 부재 시 코드 fallback "webp".
- **AC**: [x] 설정 읽기/쓰기 라운드트립 · [x] 허용 외 값 422 · [x] 기본값 webp fallback

### M11.3 프론트 — 본문 에디터 포맷 토글 + 미디어 설정 탭 — M
- **작업**: `uploadImage(file,alt,format?)` → FormData `format` 추가. 에디터 `ImageModal`(`EditorModals.tsx`)에 `자동/WebP/AVIF/원본` 세그먼트 + 사이트설정 힌트(프로토타입 마크업 이식). 설정 "미디어" 탭(신규 `MediaTab.tsx`) — `media.default_format` select, `settings/page.tsx`의 TABS·FormState·toForm/toDto 등록. `lib/admin/settings.ts` `SiteSettingsDto`에 `mediaDefaultFormat?`. **커버 `ImagePicker`는 무변경(webp 고정)**.
- **참조**: `doc/reference/admin/editor.html`(L383~402 포맷 세그먼트), Explore 매핑 체크리스트.
- **AC**: [x] 본문 업로드 시 4옵션 토글·서버 반영 · [x] 미디어 탭 저장 · [x] 커버는 webp 유지(ImagePicker webp 핀) · [x] auto가 사이트 기본값 따름

### M11.4 [검증] — S
- **작업**: 각 포맷으로 본문 이미지 업로드→발행→공개 상세에서 정상 표시(content-type 확인). nginx `mime.types`에 `image/avif` 존재 확인(없으면 1줄 추가). avif 인코딩 단위테스트(CI/로컬 binary 부재 시 `Assumptions.assumeTrue` 게이팅 + CI에 `libavif-apps` 설치).
- **AC**: [ ] 4포맷 업로드→공개 표시 E2E(실배포 이연) · [x] avif content-type `image/avif`(nginx types) · [x] 단위테스트 그린

---

## M12 — 에디터 텍스트 서식 확장 (툴바 8종)  ✅ 구현 완료(2026-06-15, `feat/m12-editor-toolbar`)

> 목표: 본문 에디터(TipTap v3) 툴바에 서식 8종 추가 — **H3 · 순서목록 · 취소선 · 밑줄 · 정렬 · 형광펜 · 표 · 체크박스목록**.
> 핵심 원칙(M6-FE-3): **에디터 출력 마크업 ↔ 백엔드 `HtmlSanitizer` 허용표 정합**. 살균표에 없는 마크업은 발행 시 제거되므로, 새 서식은 프론트(확장·버튼·`.prose` 스타일)와 백엔드(살균 허용)를 **짝으로** 구현한다.
>
> **마크업 계약(불변 — 두 레인 합의):**
> | 서식 | 마크업 | 살균표 |
> |---|---|---|
> | H3 | `<h3>` | 이미 허용(StarterKit heading [2,3]) — 변경 없음 |
> | 순서목록 | `<ol><li>` | 이미 허용 — 변경 없음 |
> | 취소선 | `<s>` | 이미 허용 — 변경 없음 |
> | 밑줄 | `<u>` | **추가**: `u` 태그(속성 없음) |
> | 정렬 | `style="text-align:left\|center\|right\|justify"` (p·h2·h3·h4) | **추가**: 해당 태그에 `style` 허용 + 후처리로 **`text-align` 4값만** 남기고 나머지 제거(보안) |
> | 형광펜 | `<mark>` | **추가**: `mark` 태그(속성 없음) |
> | 표 | `<table><tbody><tr><th><td>` (resizable:false → colgroup·style 없음) | 이미 허용(table~td + colspan/rowspan) — getHTML에 colgroup/style 없게 설정 |
> | 체크박스목록 | `<ul class="task-list"><li class="task-item" data-checked="true\|false"><div>..</div></li>` | **추가**: ul class=task-list·li class=task-item·li data-checked. **에디터엔 `<input>` 사용(상호작용), 발행 시 input/label 제거**(살균표 미허용→자동 제거), 공개 `.prose`가 `data-checked`로 CSS 체크박스 렌더(비상호작용) |
>
> **결정 M12-1(정렬)**: TextAlign 기본 inline-style 방식 채택 + 살균 후처리로 `text-align` 화이트리스트(4값)만 통과 — class 방식 커스텀 확장 회피, 보안은 후처리가 보장.
> **결정 M12-2(체크박스)**: 발행 본문에 `<input>` 미포함(보안) — 에디터는 TipTap 기본(input 상호작용), 살균이 input/label 제거하고 `li[data-checked]`만 보존, 공개 CSS가 체크 표시 렌더.

### M12.1 프론트 — TipTap 확장 + 툴바 버튼 + 공개 스타일 — L ⭐
- **작업**: 확장 설치(`@tiptap/extension-text-align`·`highlight`·`table`+`table-row`+`table-header`+`table-cell`·`task-list`+`task-item`). **밑줄은 StarterKit v3 번들(toggleUnderline) — 별도 설치 불필요**(중복 등록 시 "Duplicate extension names" 경고). `BodyEditor` extensions 등록(Highlight multicolor off, TextAlign types:[heading,paragraph], TaskList/TaskItem class=task-list/task-item). **표: 기본 Table은 `resizable:false`여도 getHTML에 colgroup/style을 직렬화하므로 `TableClean`(renderHTML 오버라이드, `table-ext.ts`)으로 제거.** **체크박스: 저장 본문이 살균으로 `data-type` 제거되므로 TaskList/TaskItem `parseHTML`을 class 매처(`ul.task-list`/`li.task-item`)로 오버라이드해 재편집 라운드트립 보존(M10 data-internal 패턴, code-review HIGH 반영).** 툴바 버튼 8종(H3·순서목록·취소선·밑줄·정렬 4종·형광펜·표 삽입+행열 조작·체크박스목록). 공개 `globals.css` `.prose` + 에디터 `admin.css` 스타일(s·u·mark·table·task-list 체크박스 ::before·text-align) — WYSIWYG 일치.
- **AC**: [x] 8종 툴바 동작 · [x] getHTML 출력이 계약 마크업과 일치(table colgroup/style 없음, taskList class+data-checked) · [x] 공개 `.prose` 스타일 일치 · [x] tsc·build green
- **소유 파일**: `frontend/components/admin/editor/{BodyEditor,EditorModals,editor-icons}.tsx` 등 editor 디렉터리, `frontend/app/globals.css`, `frontend/app/(admin)/admin.css`, `frontend/package.json`

### M12.2 백엔드 — HtmlSanitizer 허용표 확장 + 정렬 후처리 — M ⭐
- **작업**: `HtmlSanitizer` safelist에 `u`·`mark` 태그, p/h2/h3/h4에 `style` 속성, ul class·li class+data-checked 추가. 후처리 패스: ① `style`은 `text-align: left|center|right|justify`만 남기고 그 외 속성·값 전부 제거(CSS 인젝션 차단) ② ul class 화이트리스트 `task-list`·li class `task-item`·li `data-checked` 값 검증(true/false). 표는 resizable:false 전제로 기존 허용 유지(필요 시 확인). 살균 테스트: 새 태그/속성 통과 + XSS(style에 `background:url(javascript:)` 등·`<u onclick>`·input 주입) 차단 + 기존 회귀.
- **AC**: [x] u·mark·정렬·task-list 마크업 살균 통과 · [x] style은 text-align 4값만(allowlist 재조립, 그 외 제거) · [x] input/label/script/on* 차단 · [x] 기존 살균 회귀 0 (34 tests green)
- **소유 파일**: `backend/.../service/sanitize/HtmlSanitizer.java` + 살균 테스트

### M12.3 [검증] — S
- **작업**: 각 서식 적용→발행→공개 상세에서 보존·표시 확인(WYSIWYG). 살균 적대 테스트 그린. 단일 gradle clean test + 프론트 build.
- **AC**: [ ] 8종 발행 후 보존 E2E(실배포 이연) · [x] 살균 적대 테스트(우회·breakout 케이스) · [x] 빌드 green(backend clean test·frontend build)

---

## M13 — 이미지 미디어 라이브러리 (영구·DB 기반)  ✅ 완료(검증됨·실배포 E2E 이연)

> **완료 요약(2026-06-15, team 2워커·opus, 브랜치 feat/m13-media-library)**: 백엔드 `media` 테이블(V3, UNIQUE(content_hash,format)·created_at DESC)·엔티티/JSONB컨버터/리포(dedup·페이징·검색·ref-count LIKE escape)·`AdminUploadController` 확장(filename D8·usage D7·SHA-256 dedup·동시업로드 UNIQUE흡수)·`AdminMediaController`(GET/DELETE 204·409·404)·살균 figure.tt-figure/figcaption(data-media-id 발행제거)·SecurityConfig EDITOR↑ + 프론트 커스텀 Figure 노드(URL기준 사용판정 D2b·라운드트립)·라이브러리 모달(검색·전체/이글 탭·더보기·빈상태3종)·사이드 패널(본문노드 직접도출)·업로드 모달(파일명·진행률·포맷토글)·삭제확인·1.6s 플래시·media API클라이언트. **검증**: 백엔드 290 tests green·프론트 tsc/build green·verifier APPROVE·security LOW(0 blocking)·code-review 0 blocker(MEDIUM 3건 전부 수정: usage계약 cover_og정합·docMedia페이지독립·플래시). 결정 M13-D1~D8. **실환경 E2E(교차포스트 재사용·멀티인스턴스 격리·발행 캡션 보존)는 실배포 시 운영자 검증으로 이연.**

> 목표: 레퍼런스(`doc/reference/admin/assets/editor-media.js` + `editor.html`·`style.css`)의 **미디어 라이브러리** 이식 + **영구화**. 업로드한 이미지를 DB(`media` 테이블)에 기록해, **모든 포스트·모든 세션에 걸쳐** 라이브러리에서 골라 재사용. **figure+figcaption(캡션)** 삽입 + 라이브러리 패널/모달(전체 목록·검색·페이징·삽입·삭제·본문위치) + 업로드 포맷 토글. 현재 실구현은 plain `<img>` + 업로드 후 URL이 본문 HTML에만 존재(DB 기록·목록 UI 없음 — `AdminUploadController`·`LocalStorageService`, 미디어 테이블 부재 확인).
>
> **결정(확정):**
> - **M13-D1 추적 = 영구·DB 기반(B안)**: 업로드 시 `media` 테이블에 기록(url·variants·alt·width·height·format·size_bytes·content_hash·uploaded_by·created_at). 라이브러리는 이 테이블을 페이징 조회 → **다른 포스트에서 올린 이미지도 재사용 가능**(사용자 요구). 멀티 인스턴스는 공유 pg + DB 분리이므로 **테이블이 인스턴스(사이트)별로 격리** — 각 브랜드는 자기 이미지만 본다. "사용/미사용" 판정은 라이브러리 UI 표시용 부가정보일 뿐, 저장 단위는 영구 레코드. (이전 세션-스코프 A안은 교차 포스트 재사용 불가라 폐기.)
> - **M13-D1b 중복 제거(확정)**: `format=auto`를 **먼저 webp/avif로 해석한 뒤**, **(원본 바이트 SHA-256, 해석된 포맷) 복합 UNIQUE**로 dedup — 같은 파일 같은 포맷 재업로드 시 **기존 레코드 반환**(디스크 중복·UUID 난립 방지). webp/avif 각각 올리면 별도 레코드. 애니메이션 GIF는 passthrough(원본해시 그대로).
> - **M13-D2 마크업·살균**: `<figure class="tt-figure"><img><figcaption>캡션</figcaption></figure>`. 살균표에 `figure.tt-figure`·`figcaption` 추가(M6-FE-3). `data-media-id`는 **에디터 추적용 → 발행 시 제거**(공개 HTML엔 미노출). figure의 img `src`는 항상 **`media.url`로 고정**.
> - **M13-D2b 사용 판정 = URL 기준(확정)**: 발행 시 data-media-id가 제거되므로 재편집 시 figure에 id 없음 → "이 글에 사용 중"·"본문 위치"·재편집 복원은 모두 **img src URL ↔ media.url 매칭**으로 판정(data-media-id 의존 금지). 로드 시 URL 매칭으로 data-media-id 재부여.
> - **M13-D3 커스텀 노드**: TipTap **커스텀 Figure 노드**(편집 가능 figcaption NodeView) — 기본 `@tiptap/extension-image`(plain img) 대체/래핑.
> - **M13-D4 포맷 토글**: M11 토글(자동/WebP/AVIF/원본) 라이브러리 업로드 흐름에 통합(기존 로직 재사용). 커버/OG는 D3(M11)대로 **저장은 webp 고정** 유지(단 media 기록은 D7대로 함).
> - **M13-D5 삭제 정책(확정)**: 라이브러리에서 삭제 = `media` 레코드 + 디스크 파일 제거. **단 어느 글 본문에서든 참조 중이면 409 차단/경고** — ref-count는 **`posts.body LIKE '%url%'` 전수 검사**(블로그 규모 충분, 별도 조인테이블 미도입; 비용 문제 시 후속 인덱스/조인테이블). 미참조 자동 정리는 **M14 GC**로 분리.
> - **M13-D6 백필 없음(확정)**: 마이그레이션 시 기존 글 본문의 과거 이미지를 media로 백필하지 **않음**. 과거 이미지는 기존 글에선 정상 표시되나 라이브러리 목록엔 미노출. media는 M13 이후 신규 업로드부터 기록.
> - **M13-D7 커버/OG 포함(확정)**: 본문 업로드(`/api/admin/upload`)뿐 아니라 **커버/OG ImagePicker 업로드 경로도 media에 기록** → 라이브러리에서 함께 조회·재사용. (커버/OG 저장 포맷은 webp 고정 유지, 기록만 추가.) 두 업로드 경로가 모두 media insert를 거치도록 공통화.
> - **M13-D8 파일명 입력(확정)**: 업로드 모달에 **"파일명" 입력칸 추가**(alt 위/아래). 값을 넣으면 그걸 `original_filename`으로, **비우면 첨부한 파일의 원본 파일명**을 사용. 백엔드는 옵션 multipart part `filename` 수신 → `provided.trim()` 비었으면 `FilePart.filename()` 사용. 살균(경로 구분자·제어문자 제거, 길이 캡 예: 120자, 확장자는 실제 저장 포맷 따름). 디스크 key는 기존대로 UUID 샤딩(파일명은 표시·검색용 메타일 뿐, 저장 경로엔 미반영 — 트래버설·충돌 차단).
>
> **디자인 출처(확정 시안)**: `doc/reference/admin/editor-media.html`(마크업·CSS) + `doc/reference/admin/assets/editor-media-permanent.js`(UI 로직, 영구 모델). 프론트는 이 시안을 React/TipTap으로 이식한다. (구 `editor-media.js`·`editor.html`는 세션 스코프 잔재 — 참고만.)

### M13.1 백엔드 — media 테이블 + 업로드 기록 + 갤러리 API — L ⭐ ⚠️
- **작업**: ① 마이그레이션(`V3__media.sql`) — `media`(id·url·variants(jsonb)·alt·width·height·format·size_bytes·content_hash·original_filename·uploaded_by·source(body|cover_og)·created_at, **(content_hash, format) 복합 UNIQUE**, created_at desc 인덱스). ② `Media` 엔티티 + R2DBC 리포지토리. ③ **업로드 기록 공통화** — 본문 업로드(`AdminUploadController`/`ImageProcessingService`)와 **커버/OG ImagePicker 업로드 경로 둘 다** media insert를 거치게(D7). dedup은 (원본해시, 해석된 포맷) 복합키 — 충돌 시 기존 반환. original_filename 해석(D8: 입력값 trim 비었으면 FilePart.filename(), 살균·길이 캡). ④ 갤러리 API: `GET /api/admin/media`(페이징·최신순, 옵션 검색 q=filename/alt) → 목록, `DELETE /api/admin/media/{id}`(**`posts.body LIKE '%url%'` ref-count 검사** 후 파일+레코드 삭제, 참조 중이면 409). ⑤ `HtmlSanitizer` — figcaption 태그(텍스트)·`ALLOWED_FIGURE_CLASSES`={embed,tt-figure}, `data-media-id` 미허용(발행 시 제거). 권한 EDITOR↑(SecurityConfig). 백필 없음(D6). 테스트(insert·dedup·페이징·검색·삭제 ref-count 차단/허용·커버OG 경로 기록·살균 figure.tt-figure 통과/data-media-id 제거/figure.embed 회귀/XSS).
- **AC**: [x] 본문·커버/OG 업로드 모두 media insert + dedup(같은 파일·포맷 재업로드=기존 레코드) · [x] `GET /api/admin/media` 페이징·검색 · [x] `DELETE` ref-count(참조 중 409·미참조 삭제) · [x] figure.tt-figure>img+figcaption 살균 통과·data-media-id 제거·figure.embed 회귀 0·XSS 차단 · [x] 멀티 인스턴스 DB 격리

### M13.2 프론트 — 커스텀 Figure 노드 + DB 라이브러리 UI + 포맷 토글 — L ⭐
- **작업**: 확정 시안(`editor-media.html` + `editor-media-permanent.js`)을 React/TipTap으로 이식. ① 커스텀 Figure 노드(img+편집가능 figcaption, data-media-id, parseHTML 재편집 라운드트립; 사용판정은 D2b URL 기준). ② 라이브러리 모달 — 검색바+업로드버튼, 탭(전체/이 글에 사용), 썸네일 그리드(사용중 배지·하단 파일명/메타·호버 액션 삽입/본문위치/삭제), **더 보기 페이징**(`GET /api/admin/media`), 빈 상태 3종(검색없음/이글없음/전체없음). ③ 사이드 패널 — 이 글 이미지 컴팩트 그리드 + 개수 배지 + "라이브러리 열기". ④ 업로드 모달 — 드롭존+진행률, **파일명 입력(D8)**, alt, M11 포맷 토글; 성공 시 목록 prepend+본문 삽입. ⑤ 삭제 확인 모달(참조 가드 409 → 토스트). ⑥ 공개 `globals.css` `.prose figure.tt-figure`/`figcaption` + 에디터 `admin.css` 스타일(시안 CSS 이식). ⑦ lib/admin media API 클라이언트.
- **참조(시안)**: `doc/reference/admin/editor-media.html`(L10~136 CSS·L374 패널·L468 업로드모달·L521 라이브러리모달·L548 삭제모달), `doc/reference/admin/assets/editor-media-permanent.js`(전체 UI 로직).
- **AC**: [x] figure+figcaption 삽입·캡션 편집 · [x] 라이브러리 모달 DB 조회(전체/이글 탭·검색·더보기·교차 포스트 재사용) · [x] 파일명 입력(미입력 시 원본명) · [x] 포맷 토글 · [x] 삭제 ref-count 토스트 · [x] 재편집 라운드트립(URL 매칭) · [x] 공개 WYSIWYG · [x] tsc·build green

### M13.3 [검증] — S
- **작업**: 포스트A 업로드→발행. 포스트B 새 글에서 **라이브러리 열어 A의 이미지 골라 삽입**→캡션→발행→공개 상세 표시(figcaption 보존). 같은 파일 재업로드 dedup 확인. 참조 중 이미지 삭제 차단(409). 재편집 라운드트립. 살균 회귀. 멀티 인스턴스 격리(인스턴스2에서 인스턴스1 이미지 안 보임).
- **AC**: [ ] 교차 포스트 재사용 E2E(실배포) · [x] dedup 동작 · [x] 참조 중 삭제 차단 · [ ] 캡션 발행 후 보존(실배포) · [x] 빌드 green

---

## M14 — orphan 업로드 파일 GC (별도·후속)  ✅ 완료(검증됨·실배포 정리 운영자)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m14-orphan-gc)**: `MediaGcService`(참조집합 스캔→미참조 media 레코드·순수 orphan 파일 산출→보존기간 가드→dry-run 리포트 or 삭제·실행 가드 AtomicBoolean) + `POST /api/admin/media/gc?dryRun=`(**SUPER_ADMIN 전용**·dryRun 기본 true·중복 실행 409) + `MediaGcScheduler`(opt-in `app.media.gc.scheduler.enabled` 기본 false·dry-run 기본 true·cron) + 프론트 설정 미디어탭 "미사용 미디어 정리"(미리보기→확인 모달→삭제·SUPER_ADMIN 게이트). 참조 소스 = post.body/cover/og + site_setting(JSONB) + **admin_user.avatar + review_detail.verdict_summary + category.description**(최대 포괄). freedBytes=삭제 파일 실크기 합산. **검증**: 백엔드 301 tests green·프론트 tsc/build green·verifier(lead 직접 재현)·security LOW(0 blocking, 4대 위협 차단)·code-review APPROVE(0 blocker/high). 결정 M14-D1~D5. **실제 정리 실행(실삭제)은 실배포 시 운영자가 dry-run 확인 후 수행.**

> 목표: **어느 글 본문에서도 참조되지 않는 미디어**(디스크 `/uploads` 파일 + `media` 레코드)를 안전하게 정리. 파괴적 작업이라 에디터 기능과 분리해 독립 설계·검증.
>
> **결정(확정):** M13이 영구 `media` 테이블을 두지만, 레코드 존재 ≠ 본문 참조다 — 라이브러리에 올렸다 어느 글에도 안 쓴 이미지(미참조 레코드)와, 본문에서 뺐지만 파일이 남은 orphan이 누적된다. GC는 ① 전(全) 글 본문·설정 스캔으로 참조 집합 산출 → ② `media` 레코드·디스크 파일과 차집합 = 미참조 → 정리. **공유 파일 삭제 위험(여러 글 참조)** 때문에 ref-count 방식 필수. M13.1의 `DELETE` 즉시삭제(참조 중 차단)와 상보적 — GC는 미참조분의 일괄·자동 정리 담당.
>
> **결정 상세(확정):**
> - **M14-D1 참조 소스 = 최대 포괄(구현 확정)**: `post.body`(figure img src·내부링크) + `post.cover_image` + `post.og_image` + **`site_setting` 전 값(JSONB·중첩 홈빌더 블록 포함)** + **`admin_user.avatar`** + **`review_detail.verdict_summary`** + **`category.description`**. 어디든 `/uploads` URL이 나오면 사용 중(인메모리 substring contains). 누락=오삭제 직결이라 최대 포괄(스키마 전 텍스트/이미지 컬럼 망라). media 레코드는 **base url 또는 variant url 중 하나라도** 참조되면 보존.
> - **M14-D2 정리 대상 2종**: ① 어디에도 참조 안 된 **media 레코드** → 레코드 + variants 파일 전부 삭제. ② media 레코드도 없고 참조도 없는 **순수 orphan 디스크 파일**(M13 이전 잔재·스트레이) → 파일 삭제. (D6 백필 없음이라 과거 글 이미지는 본문 참조로 보호됨.)
> - **M14-D3 트리거 = 수동 API+버튼 & cron 둘 다**: ① `POST /api/admin/media/gc?dryRun=`(**SUPER_ADMIN 전용**, dryRun 기본 true=목록만, `dryRun=false`로 실삭제) + 관리자 UI 버튼(미리보기→확인 후 삭제). ② 스케줄러 `@Scheduled`(cron 설정 — `app.media.gc.scheduler.enabled` 기본 **false**·opt-in, `app.media.gc.scheduler.cron` 기본 "0 0 4 * * *", `app.media.gc.scheduler.dry-run` 기본 **true**=enabled여도 로그만, 운영자가 false로 실삭제 전환).
> - **M14-D4 보존기간 = 설정값(기본 7일)**: `app.media.gc.retention-days`(기본 7). 업로드(`media.created_at`) N일 미만 미참조 레코드/파일은 **제외**(작성 중 글·방금 올린 라이브러리 이미지 보호). 순수 orphan 파일은 파일 mtime 기준.
> - **M14-D5 안전**: dry-run 기본·삭제 로그(개수·경로) 남김·복구 가이드 README. 트래버설/루트이탈 차단(M13 `LocalStorageService.delete`/`keyFor` 재사용). 멀티 인스턴스는 DB+`/uploads` 볼륨 분리라 인스턴스별 독립 실행.

### M14.1 백엔드 — orphan 스캔·정리 서비스 + 관리자 API + 스케줄러 — M ⚠️
- **작업**: `MediaGcService`(참조집합 스캔 D1 → 미참조 media 레코드·orphan 파일 산출 D2 → 보존기간 가드 D4 → dry-run 리포트 or 삭제). `AdminMediaGcController` `POST /api/admin/media/gc?dryRun=`(SUPER_ADMIN, 리포트 응답). 스케줄러 빈(D3 config 플래그). config 키 `app.media.gc.*`. 삭제는 M13 `MediaService`/`StorageService` 재사용(레코드+variants·트래버설 차단). 로그(삭제 개수·경로). 테스트(참조집합 정확·보존기간 가드·dry-run 미삭제·실삭제 orphan만·참조중 보존·SUPER_ADMIN 인가·orphan 디스크파일).
- **AC**: [x] 참조 집합 정확(본문·커버·OG·설정 전부·variant 포함) · [x] dry-run·보존기간 가드 · [x] 사용 중 파일 미삭제(오삭제 0) · [x] SUPER_ADMIN 전용 · [x] 스케줄러 opt-in·dry-run 기본 · [x] 로그

### M14.2 프론트 — 관리자 미사용 미디어 정리 UI — S
- **작업**: 설정 › 미디어 탭(또는 유지보수 섹션)에 "미사용 미디어 정리" — 미리보기(dry-run) 버튼 → 결과(미참조 개수·목록·보존기간 제외 수) 표시 → "삭제 실행" 확인 모달 → `dryRun=false` 호출. SUPER_ADMIN만 노출. `lib/admin` API 클라이언트 추가.
- **AC**: [x] dry-run 미리보기 · [x] 확인 후 삭제 · [x] SUPER_ADMIN 게이트 · [x] tsc/build green

### M14.3 [검증] — S
- **작업**: 시드+업로드 후 orphan 생성→dry-run 확인→실삭제→참조 파일 보존 확인. 작성 중(보존기간 내) 파일 미삭제. SUPER_ADMIN 인가.
- **AC**: [x] orphan만 삭제 · [x] 참조·신규 파일 보존 · [x] 백엔드 test green·프론트 build green

---

## M15 — 공개 다크 테마 팔레트 갱신 (Dimmed Gray)  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, lead 직접·브랜치 feat/m15-dark-theme)**: 공개 다크 테마를 웜/저명도(hue 60·bg 0.165)에서 **Dimmed Gray(쿨 그레이 hue 255·한 단계 밝게: bg 0.25·surface 0.298·border 0.4·text-faint 0.67)**로 교체. **두 곳 동기**: ① `globals.css` 정적 `html[data-theme="dark"]` 블록(폴백·buildTokens 미설정 토큰 --auto/--it/--ad-* 출처) ② `lib/theme.ts buildTokens` 다크 분기. **결정(확정)**: 시드 톤=warm·마이그레이션 불변이라, buildTokens 다크 표면(bg·surface·border·text)을 **톤(h)·accent와 무관하게 쿨그레이 255 고정**(레퍼런스 일치 — 톤 선택은 라이트·accent에만 영향). accent 계열만 accent 유래. 부수: `.mark.has-img` 추가(M9 공개 헤더 이미지 로고 — Brand.tsx가 쓰는데 globals에 규칙 없던 갭 보강), `.legal-page`는 실 법적페이지가 사용하므로 **유지**(레퍼런스의 제거는 프로토타입 정리일 뿐). 라이트 무변경. 검증: 프론트 tsc/build green·대비 적정(text 0.945 on bg 0.25 고대비). **M15.2 실환경 다크 토글·테마저장 대조는 실배포 시.** 범위=공개만(관리자 셸 admin.css 다크는 별개·무변경).

> 목표: 레퍼런스 `doc/reference/assets/style.css`의 다크 테마 수정 반영 — 기존 **웜/저명도(bg `oklch(0.165 .005 60)`, hue~60 brown)**에서 **"Dimmed Gray"(쿨 그레이 hue 255·한 단계 밝게: bg `0.25`·surface `0.298`·border `0.4`·text-faint `0.67`, accent-soft 쿨)**로 교체. 카테고리색(`--auto`/`--it`)·광고토큰(`--ad-*`)도 동반 조정(레퍼런스 diff 참조).
>
> **결정/주의**: 실구현 다크 테마는 **두 곳**에 있다 — ① `frontend/app/globals.css`의 정적 `html[data-theme="dark"]` 블록(폴백) ② **`frontend/lib/theme.ts buildTokens`의 dark 분기**(테마 스튜디오 DB 테마가 globals를 런타임 덮어씀 — 현재 `--bg=oklch(0.165 …)`·gray hue를 accent에서 유도). **두 곳을 함께 고쳐야** DB 테마가 옛 팔레트로 되돌리지 않는다. 레퍼런스는 다크 표면 hue를 accent와 분리해 **고정 쿨 그레이(255)**로 둠 — buildTokens의 hue 유도 로직 변경 여부 결정 필요(고정 255 vs accent유래 유지+명도만 상향).
> **참조**: `doc/reference/assets/style.css` diff(`html[data-theme="dark"]` 블록). 같은 파일의 부수 변경 2건은 별도 판단 — ⓐ `.mark.has-img`(이미지 로고가 모노그램 대체, M9 브랜딩 — 실구현 반영 여부 확인) ⓑ `.legal-page` 블록 **삭제**(레퍼런스 정리 — 실구현 법적페이지 스타일은 별도 위치라 영향 확인).

### M15.1 프론트 — 다크 팔레트 globals.css + buildTokens 동기 — S
- **작업**: `globals.css` `html[data-theme="dark"]` 토큰을 레퍼런스 Dimmed Gray 값으로 교체. `lib/theme.ts buildTokens` dark 분기를 같은 명도/hue 정책으로 맞춤(테마 스튜디오 미리보기↔공개↔폴백 3자 일치). 라이트는 무변경. (선택) `.mark.has-img` 이미지 로고 CSS 확인·반영.
- **AC**: [x] 공개 다크 모드가 Dimmed Gray로 표시 · [x] 테마 스튜디오 DB 테마 적용 시에도 새 명도 유지(옛 0.165 회귀 없음) · [x] 라이트 무변경 · [x] WYSIWYG(미리보기=공개)

### M15.2 [검증] — S
- **작업**: 공개/관리자 다크 토글, 테마 스튜디오 저장 후 공개 다크 표시 대조. 대비(가독성) 확인.
- **AC**: [x] 다크 토글·테마저장 후 새 팔레트 · [x] 대비 적정

---

## M16 — 사이트 설명(기본 메타 설명) 동적화  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, lead 직접·브랜치 feat/m16-site-description)**: `BrandingConfig` record + `description`(≤200자 검증)·프론트 `getSiteDescription()`(branding.description→SITE_DESCRIPTION 폴백, getSiteName 동형)·소비처 3곳(app/layout·(public)/page·rss.xml route — `lib/seo/metadata.ts`는 실제 SITE_DESCRIPTION 미사용이라 제외)·`BrandTab` 사이트 설명 textarea(탭별 저장 흐름 그대로). 공개 GET /api/settings·관리자 PUT 모두 같은 record라 자동 노출. 검증: 백엔드 303 tests green(description 왕복·공개노출·200자 422 신규 2건)·프론트 tsc/build green. RSS는 cdata·메타는 Next 이스케이프로 XSS 안전.

> 목표: 브랜드 설정에 **사이트 설명(site description / 태그라인)** 필드 추가 — 현재 `lib/site.ts`의 `SITE_DESCRIPTION` **하드코딩 상수**를 사이트명(M9)처럼 DB(`branding`) 기반 동적값으로 전환. **사이트 전역 기본 메타 설명**(검색 스니펫·og:description)이며, 글 단위 SEO 메타 설명과는 별개.
>
> **결정**: 메타용 설명(1~2문장, 권장 ≤160자)으로 둔다. 미설정 시 `SITE_DESCRIPTION` 상수로 graceful fallback. branding JSON에 `description` 추가(공개 노출 — 이미 branding은 PUBLIC_KEY).

### M16.1 백엔드 — BrandingConfig.description — XS
- **작업**: `BrandingConfig` record(+ 프론트 `lib/admin/settings.ts BrandingConfig`)에 `description`(String, 선택) 추가. `SettingsAdminService.validateBranding`에 길이 검증(예: ≤200, trim, 빈값 null). nameKo 필수 정책 불변.
- **AC**: [x] description 저장/조회 · [x] 길이 초과 422 · [x] 미설정 허용(null)

### M16.2 프론트 — getSiteDescription + 소비처 연결 + BrandTab 칸 — S
- **작업**: `getSiteDescription()`(async, `branding.description` → 없으면 `SITE_DESCRIPTION` 상수, `getSiteName`과 동형). 소비처 4곳을 동적값으로 교체(상수 fallback 유지): `app/layout.tsx`(루트 메타), `app/(public)/page.tsx`(홈), `app/rss.xml/route.ts`(피드 설명), `lib/seo/metadata.ts`(기본 description). `BrandTab`에 "사이트 설명" textarea + 힌트(검색·SNS 공유 기본 설명, ~160자). 탭별 저장(M-settings) 흐름 그대로(브랜드 섹션에 포함).
- **AC**: [x] BrandTab에서 편집·저장 · [x] 홈·루트 메타·og:description·rss에 동적 반영 · [x] 미설정 시 상수 fallback · [x] tsc·build green

### M16.3 [검증] — XS
- **작업**: 설명 변경→저장→홈 메타/og·rss 반영 확인(캐시 settings 태그 무효화). 미설정 fallback.
- **AC**: [ ] 변경 반영 E2E(실배포) · [x] fallback 동작

---

## M17 — 미디어 라이브러리 북마크 (사이트 공용)  ✅ 완료(검증됨)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m17-media-bookmark)**: 마이그레이션 V4(`media.bookmarked` 불리언 + `WHERE bookmarked` 부분 인덱스) · `PATCH /api/admin/media/{id}/bookmark`(set 멱등·빈 바디 null 422·EDITOR↑·CSRF) · `GET ?bookmarked=true` 필터(q·페이징과 AND, count 동일 필터) · `MediaItem.bookmarked` · **GC 제외(M17-D2: 북마크 url을 referenced 집합에 넣어 레코드+variants 파일 둘 다 보존)** + 프론트 셀 우상단 북마크 토글(낙관적·롤백) · 북마크 탭(전체/이 글/북마크, 모달 오픈 시 eager 로드로 카운트 정확) · synthetic docMedia 버튼 비노출 · PATCH를 CSRF MUTATING에 추가. **검증**: 백엔드 313 tests green(토글·필터·GC제외·빈바디422·CSRF403 포함)·프론트 tsc/build green·verifier APPROVE·code-review APPROVE(0 blocker/high, MEDIUM 카운트드리프트·docMedia 수정). 결정 M17-D1(사이트 공용)·M17-D2(GC 제외). M17.3 실환경 재사용 E2E는 실배포 시.

> 목표: 라이브러리 이미지를 **북마크(즐겨찾기)**해 **"전체 / 이 글에 사용 / 북마크"** 3탭으로 자주 쓰는 이미지를 빠르게 재사용. 셀 **우상단** 북마크 토글 버튼(좌상단 "사용 중" 배지와 위치 분리).
>
> **결정(확정):**
> - **M17-D1 범위 = 사이트 공용(전역)**: `media`에 `bookmarked` 불리언(기본 false) 1개 추가(마이그레이션 V4). 모든 운영자가 북마크를 공유(운영자별 개인 join 테이블 아님 — 구현 단순, 1인/소수 운영 적합).
> - **M17-D2 GC 제외(M14 연계)**: 북마크된 media는 **orphan GC(M14) 대상에서 제외**(="보관" 의도 존중 — 미참조·보존기간 지나도 북마크면 미삭제). `MediaGcService` 미참조 산출에서 `bookmarked=true` 제외.
> - 북마크 버튼은 상시 노출(호버 불필요 — 찾기 쉽게).

### M17.1 백엔드 — bookmarked 컬럼 + 토글 API + 필터 + GC 제외 — S
- **작업**: 마이그레이션 `V4`(`media.bookmarked boolean not null default false`, 부분 인덱스 선택). `PATCH /api/admin/media/{id}/bookmark`(토글, EDITOR↑) → 갱신된 상태 반환. `GET /api/admin/media`에 `bookmarked` 옵션 필터(`?bookmarked=true`). `MediaItem`에 `bookmarked` 필드 추가. `MediaGcService` 미참조 산출에서 `bookmarked=true` 제외(M17-D2). 테스트(토글·필터·GC 제외·인가).
- **AC**: [x] 토글 저장 · [x] `bookmarked=true` 필터 · [x] `MediaItem.bookmarked` 노출 · [x] 북마크된 미참조 GC 미삭제 · [x] EDITOR↑

### M17.2 프론트 — 북마크 버튼 + 북마크 탭 — S
- **작업**: 라이브러리 셀 우상단 북마크 토글 아이콘(채워짐=북마크). 탭에 **"북마크"**(배지=개수) 추가 → `bookmarked=true` 조회. `mediaApi.toggleBookmark` + `MediaItem` 타입에 `bookmarked`. `use-media-library` 상태·낙관적 업데이트. 사용 중 배지(좌상단)와 시각 분리.
- **AC**: [x] 버튼 토글·즉시 반영 · [x] 북마크 탭 필터 · [x] tsc/build green

### M17.3 [검증] — XS
- **작업**: 북마크 토글→북마크 탭 표시→다른 글에서 재사용. GC dry-run 리포트에 북마크된 미참조 미포함 확인.
- **AC**: [ ] 북마크 재사용 E2E(실배포) · [x] GC 북마크 제외

---

## M18 — 본문 이미지 사이즈 조절 (TipTap Figure)  ✅ 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-16, team 2워커·opus, 브랜치 feat/m18-image-resize)**: 프리셋 방식 채택 — **작게(`size-sm`) / 기본(클래스 없음) / 와이드(`size-wide`)**. 백엔드 살균 `ALLOWED_FIGURE_CLASSES`에 size-sm·size-wide 추가(allowlist·임의 size 클래스 제거). 프론트 `figure-ext` `size` 속성(rendered:false·class 기반 라운드트립 parseHTML)·NodeView 프리셋 토글 바(비편집 DOM — **renderHTML 직렬화에 미포함**, getHTML엔 figure>img+figcaption만)·공개/에디터 CSS. **결정: 인라인 style/width 금지(살균 제거됨), 클래스만. size-wide breakout은 SINGLE 레이아웃(`.wrap:not(.layout)`·article-wrap 뷰포트중앙)에서만 viewport-안전(`min(1080px,100vw-48px)`·중앙), STANDARD(`.wrap.layout` 비대칭 3컬럼)는 100%(컬럼 꽉·overflow 0).** size-sm img는 width:auto·max-width:100%(작은 이미지 강제확대 방지). **검증**: 백엔드 318 tests green(살균 size 5건)·프론트 tsc/build green·verifier APPROVE·code-review(HIGH size-wide overflow → SINGLE한정 breakout으로 수정·MEDIUM size-sm·LOW media-flash classList 토글 반영). M18.3 실환경 시각확인(SINGLE/STANDARD×모바일/데스크톱)은 실배포 시.

> 목표: 에디터 본문 이미지 크기 조절. TipTap 기본 `@tiptap/extension-image`는 **리사이즈 UI 없음** → 이미 쓰는 **커스텀 Figure 노드(`figure-ext.ts`)**에 추가. 살균기가 **이미 `img width`/`height` 허용**(`HtmlSanitizer:159`)이라 추가 작업 최소.
>
> **결정(구현 시 확정):** 방식 — ⓐ **프리셋 클래스**(기본/와이드/작게: `figure.size-*`, `ALLOWED_FIGURE_CLASSES`에 추가 필요) / ⓑ **드래그 자유**(img `width` 속성 — 살균 이미 허용, 백엔드 무변경) / ⓒ **둘다**(프리셋+미세조정). 블로그 반응형 일관성엔 프리셋 권장, 유연성엔 드래그. img는 `max-width:100%`로 반응형 보장.
> **주의(M6-FE-3)**: 발행 마크업이 살균 통과해야 — `img width/height`는 허용, `figure.size-*` 클래스는 allowlist 추가 필요, 인라인 `style`은 제거됨.

### M18.1 백엔드 — (프리셋 채택 시) 살균 figure size 클래스 허용 — XS
- **작업**: 프리셋 방식이면 `ALLOWED_FIGURE_CLASSES`에 `size-*` 화이트리스트 추가 + 회귀 테스트. 드래그-only면 **백엔드 무변경**(`img width` 이미 허용).
- **AC**: [x] (프리셋) size 클래스 살균 통과·기존 figure 회귀 0

### M18.2 프론트 — Figure 리사이즈 UI — S~M
- **작업**: `figure-ext`에 리사이즈(프리셋 버튼 or NodeView 드래그 핸들), width 속성/size 클래스 설정·재편집 라운드트립. 공개 `.prose` CSS(`figure.size-*`·`img{max-width:100%}`). 살균 정합.
- **AC**: [x] 본문 이미지 크기 조절·발행 후 보존 · [x] 반응형(모바일 안 깨짐) · [x] tsc/build green

### M18.3 [검증] — XS
- **작업**: 크기 조절→발행→공개 표시 일치·재편집 라운드트립·모바일 폭 확인.
- **AC**: [x] WYSIWYG · [x] 반응형

---

## M19 — 에디터 개선 묶음 (Phase 1)  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-16, team 3워커·opus — editor-core/editor-panels/backend 파일소유 레인)**: 8개 작업 전부 구현. 사전 고정 계약(CTA 클래스 7종 = `btn,post-link,btn-accent,btn-neutral,btn-outline,btn-sm,btn-lg` / authorName 키)으로 워커 간 충돌 0. **검증**: tsc green·M19 변경 14개 프론트 파일 eslint 0 errors(repo 잔여 lint 10건은 M19 미변경 theme/users 기존 이슈)·백엔드 `./gradlew test` green(HtmlSanitizerTest 59·AdminPostIntegrationTest 16, 신규 9건)·독립 verifier APPROVE·code-review APPROVE(0 blocker/high)·security LOW(0 blocking). **Bounded fix**: CoverCropModal lint(ref-render→state·set-state-in-effect→onload)·MediaLibrary 선택모드 중복 onSelect 토스트(stopPropagation)·크롭 소스좌표 원본경계 클램프. **잔여(실배포 시각확인)**: M19.3 툴바 sticky `--editor-head-h:116px` 근사값(z-index 15<20로 겹침 시 헤더가 위라 깨짐 0, 실측 조정만)·모바일, size-wide/크롭/커버 시각.

> **출처**: 운영자 사용 피드백(2026-06-16) 항목 #3·4·5·6·7·8·9 + 테이블 헤더 강조 추가. **PR 3건으로 분할**(주제별 깔끔, "기능 단위 묶음" 결정).
> - **PR A — 에디터 UX(프론트 only, 마이그레이션 ✗)**: M19.1~M19.5
> - **PR B — 에디터 콘텐츠 기능(FE + 백엔드 살균)**: M19.6~M19.7
> - **PR C — 작성자 필명(Flyway V5)**: M19.8
>
> **결정 로그(2026-06-16 의논 확정)**:
> - #3 커버↔라이브러리: **데이터는 이미 `media` 테이블·`/api/admin/upload` 공유 중**(커버는 `usage:cover_og`). UX만 분리 → ImagePicker에 "라이브러리에서 선택" 연결(기존 `MediaLibrary` 재사용). 마이그레이션·백엔드 무변경.
> - #4 커버 잘림: 백엔드는 **축소만**(crop 없음), 잘림은 공개 카드 `aspect-ratio`+`object-fit:cover`. **업로드 시 크롭 툴**(클라이언트 드래그 크롭 → 확정 이미지 업로드) 채택.
> - #7 CTA: **프리셋 클래스 채택**(자유 hex 색은 살균 `style` 표면 확대로 비채택). 색 3~4종 + 크기 3종 → 노드 attr → renderHTML 클래스 → `ALLOWED_A_CLASSES` 확장(M18 패턴).
> - #9 작성자: **글별 필명 override**("여러 사람처럼" 의도). `post.author_name` 컬럼(V5, NULL=계정 `display_name` 폴백). 글 단위라 과거 글 소급 변경 없음.
> - 테이블 강조: **th 기반 헤더 행/열 토글**(살균 이미 `th` 허용 → 백엔드 무변경). **톤=회색(`--surface-2`)** 결정(accent 틴트 비채택). 의미상 헤더라 a11y/SEO 유리.

### M19.1 (#5) 발췌 입력 위치 이동 — XS · PR A
- **작업**: `PostEditor.tsx`의 dek(발췌) textarea를 본문 에디터 아래 → 제목 입력(`.editor-head`) 바로 아래로 이동. 상태(`patch({dek})`)·200자 카운터 유지.
- **AC**: [x] 발췌가 제목 아래 노출 · [x] 저장/자동저장 정상 · [x] tsc/build green

### M19.2 (#8) 에디터 본문 너비 제한(WYSIWYG) — XS · PR A
- **작업**: `admin.css` `.tt-body`에 `max-width:760px; margin-inline:auto;` 추가(공개 `.article-wrap` 760px와 일치). 표/와이드 이미지(`size-wide`) breakout 회귀 확인.
- **AC**: [x] 편집 폭=공개 폭 · [x] size-wide/표 안 깨짐(컨테이너 기준 회귀 0) · [x] build green

### M19.3 (#6) 서식 툴바 상단 고정 — S · PR A
- **작업**: `.tt-toolbar`를 `position:sticky`로(현재 `.editor-head`만 sticky `top:var(--topbar-h)`). editor-head 높이만큼 offset·z-index 조정(헤더 아래 겹침 0).
- **AC**: [x] 본문 스크롤 시 툴바 상단 고정(sticky) · [ ] editor-head와 겹침/깜빡임 0(z-index 방어 완료·`--editor-head-h` 실측 조정은 실배포 시) · [ ] 모바일 확인(실배포)

### M19.4 (#3) 커버 ↔ 미디어 라이브러리 선택 연결 — S · PR A
- **작업**: `ImagePicker.tsx`(커버)에 "라이브러리에서 선택" 버튼 추가 → 기존 `MediaLibrary` 모달 재사용해 기존 미디어 URL을 커버로 지정. 새 업로드(`usage:cover_og`) 경로는 유지.
- **AC**: [x] 라이브러리 이미지로 커버 지정 · [x] 신규 업로드도 동작 · [x] build green

### M19.5 (테이블 강조) 헤더 행/열 토글 — S · PR A
- **작업**: 표 내부(`inTable`) 툴바에 "헤더 행"·"헤더 열" 토글 버튼(`toggleHeaderRow`/`toggleHeaderColumn`). 강조색=`--surface-2`(회색). **공개 CSS 보정**: TipTap th는 `tbody` 안 → `.prose thead th`(globals.css:473)만으론 안 먹음 → `.prose table th`·첫 열 th 강조 규칙 추가. 에디터 CSS(`table.tt-table th`)는 기존 활용.
- **AC**: [x] 최상단 행/최좌측 열 강조 토글 · [x] 발행 후 공개 화면에서 강조 표시(th 살균 통과·`.prose table th`) · [x] 독립 토글(둘다/하나/끄기)

### M19.6 (#7) CTA 버튼 프리셋(색·크기) — M · PR B
- **작업**: `nodes.ts` `CtaBlock`에 `color`/`size` attr → renderHTML 클래스(예: `btn btn-accent btn-lg`). `EditorModals.tsx` CtaModal에 색 3~4종·크기 3종 토글 UI. 백엔드 `HtmlSanitizer.ALLOWED_A_CLASSES`에 프리셋 클래스 추가(allowlist·임의 클래스 제거). 에디터/공개 CSS. parseHTML 라운드트립.
- **주의(M6-FE-3)**: 인라인 `style`은 살균 제거 → **클래스만**. `href` 게이트 불변.
- **AC**: [x] 색·크기 선택·발행 후 보존(FE 출력 클래스 = BE allowlist 정합) · [x] 살균 통과(허용 외 클래스 제거 테스트 5건) · [x] 백엔드 cleantest green

### M19.7 (#4) 커버 업로드 크롭 툴 — M · PR B
- **작업**: 커버 업로드 모달에 드래그 크롭 UI(비율 가이드 = OG/커버 비율). 크롭 확정 이미지를 `/api/admin/upload`로 업로드(백엔드는 받은 이미지 그대로 축소·기존 로직). 라이브러리 선택(M19.4)과 분기 정합.
- **AC**: [x] 업로드 시 크롭·원하는 영역 지정(canvas 좌표역산·경계클램프) · [x] 커버/카드/OG 비율 정합 · [x] build green

### M19.8 (#9) 작성자 글별 필명 override — M · PR C · **Flyway V5**
- **작업**: `V5__post_author_name.sql` — `post.author_name VARCHAR(60) NULL`(NULL=계정 `display_name` 폴백). 백엔드 post write/응답 DTO·살균(텍스트만). 에디터 설정 패널에 "이 글 작성자명"(선택) 입력. 공개 `Byline`에 작성자명 렌더(**현재 누락 복원**)·JSON-LD `author.name` 정합(override 우선).
- **AC**: [x] 글별 작성자명 지정·미지정 시 계정명 폴백 · [x] 공개 바이라인 노출 · [x] JSON-LD 정합(override 우선) · [x] 백엔드 tests green

### M19.9 [검증] — S
- **작업**: 독립 verifier + code-reviewer(+필요 시 security: CTA 클래스·작성자명 살균). 백엔드 cleantest·프론트 tsc/build green 재현. PR A/B/C 각 머지 전.
- **AC**: [x] verifier APPROVE · [x] code-review 0 blocker · [x] 전 테스트 green(+security LOW 0 blocking)

---

## M20 — 공개면/구조 묶음 (Phase 2)  ✅ 코드 완료(검증됨·실배포 E2E 권장)

> **완료 요약(2026-06-16, team 3워커·opus — be-m20/fe-public/fe-category + 리드 ad-rail 정리 + bounded fix)**: 광고 더미 제거·카테고리별 레이아웃(V6)·푸터 하이브리드 CMS(V7). **검증 중 code-reviewer가 푸터 관리자 FE↔BE 계약 5 BLOCKER 적발**(공개 계약만 고정·관리 API DTO 형태 미고정이 원인 — 링크 pageSlug/externalHref·reorder `{ids}`·/links/order·그룹/링크 분리조회·href필드). **BE를 권위(테스트로 잠김)로 FE 정합**(footer.ts·footer/page.tsx 재작성). 이중 XSS 방어: FE SiteFooter `classifyHref`(unsafe 비링크 강등)+BE externalHref 스킴 allowlist(+테스트). **검증**: 백엔드 350 tests green·프론트 tsc 0·next build green(32/32)·verifier PASS·security LOW(0 blocking)·code-review 5 blocker→수정 후 0. ⚠️ 교훈: 멀티레인은 **공개뿐 아니라 관리 API DTO 형태까지** 사전 고정해야(BE/FE 각자 green이 통합 보장 못함). **잔여**: 실배포 E2E(푸터/페이지 CRUD·드래그·/p/ 공개·카테고리 레이아웃 시각)는 운영자.

> **출처**: 운영자 피드백(2026-06-16) 항목 #1·2·10. **PR 3건 분할**.
> - **PR D — 홈/공개 광고 더미 제거(프론트 only)**: M20.1
> - **PR E — 카테고리별 레이아웃(Flyway V6)**: M20.2
> - **PR F — 푸터 하이브리드 CMS(Flyway V7)**: M20.3
>
> **결정 로그(2026-06-16 의논 확정)**:
> - #10 광고: **공개 전체에서 더미 placeholder 미노출**(렌더 null). 슬롯 인프라·직접판매 `AdBlock`(홈빌더 ad 블록)은 유지 — 실광고 설정 전까지 빈 화면.
> - #2 카테고리: **카테고리별 개별 레이아웃**. `category.layout JSONB`(V6) + 홈빌더 블록/검증·관리 UI 재사용. layout 비어있으면 현행 기본 페이지.
> - #1 푸터: **하이브리드** — 메뉴 구조(대분류+링크+순서) DB화 + 일반 페이지 CMS(에디터 작성). **개인정보/이용약관은 코드 유지**(사업자정보 동적주입·법적 정확성 리스크).

### M20.1 (#10) 홈/공개 광고 더미 미노출 — S · PR D
- **작업**: `AdSlot.tsx` 더미 placeholder(AdLeaderboard/Skyscraper/Inline/Box/Halfpage/StickyFoot/TaboolaWidget)를 전 공개 페이지에서 미노출(렌더 null 또는 호출부 제거). 직접판매 `AdBlock`은 유지. 레이아웃 공백 정리(빈 레일/사이드바 깨짐 0).
- **AC**: [x] 공개 전 화면 더미 광고 미노출(AdSlot 7종 null·전 페이지 no-ad-rail) · [x] AdBlock 정상 · [x] 레이아웃 깨짐 0(.no-ad-rail 2컬럼) · [x] build green

### M20.2 (#2) 카테고리별 레이아웃 빌더 — M~L · PR E · **Flyway V6**
- **작업**: `V6__category_layout.sql` — `category.layout JSONB NOT NULL DEFAULT '[]'`. 백엔드 `CategoryAdminService`/Controller에 layout PUT·블록 검증(홈빌더 로직 재사용). 관리자 카테고리 편집에 레이아웃 빌더 UI(홈빌더 컴포넌트 재사용). 공개 카테고리 페이지: layout 있으면 블록 렌더, 없으면 현행 기본(글 그리드).
- **AC**: [x] 카테고리별 레이아웃 저장·공개 반영(layout 계약 정합) · [x] 빈 layout 폴백 정상(현행 기본) · [x] 블록 검증(LayoutBlockValidator 홈빌더 공유) · [x] 백엔드 tests green

### M20.3 (#1) 푸터 하이브리드 CMS — L · PR F · **Flyway V7**
- **작업**: `V7__footer_pages.sql` — 푸터 메뉴 그룹/링크(대분류+순서) + 일반 페이지(`page`: slug·title·body html·순서) 모델. 백엔드 CRUD·순서변경·살균(본문). 관리자 UI(그룹/페이지 추가·드래그 순서·에디터). 공개 푸터가 DB 메뉴 렌더, 동적 페이지 라우트(`/[page-slug]`). **법적/이용약관/개인정보 페이지는 코드 유지**(현행 동적주입). `lib/site-constants.ts` 하드코딩 푸터 링크 → DB 소비로 전환.
- **AC**: [x] 관리자에서 대분류·하위페이지 추가/순서변경(FE↔BE 계약 정합 — 5 blocker 수정) · [x] 공개 푸터·페이지 반영(/p/{slug}) · [x] 법적 페이지 무영향(코드 유지·/p/ 프리픽스) · [x] 살균 통과(page.body 이중·externalHref 스킴검증) · [x] 백엔드 tests green · [ ] 실배포 CRUD·드래그 E2E(운영자)

### M20.4 [검증] — S
- **작업**: 독립 verifier + code-reviewer(+security: 푸터 페이지 본문 살균·카테고리 layout 주입). 마이그레이션 V6/V7 적용 확인. 전 테스트 green.
- **AC**: [x] verifier PASS · [x] code-review 0 blocker(5건 적발→수정) · [x] 마이그레이션 V6/V7 정상 적용 · [x] 전 테스트 green(BE 350·FE tsc/build)

---

## M21 — M20 후속(푸터 시드·법적/소개 페이지 CMS화·커버 개선)  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-16, team 3워커·opus 동기병렬 — be-m21/fe-pages/fe-cover + bounded fix)**: V8 푸터 시드·V9 시스템페이지+토큰·V10 커버포커스. **검증 중 code-reviewer가 2건 적발**: ① [BLOCKER] BE `PostSummary`에 coverFocusX/Y 누락 → 목록 카드(4:3·16:9)에서 포커스 무시(상세만 동작) — **M20 5-blocker와 동일 패턴**(각자 green이 통합 보장 못함, M21.4 경고대로). ② [HIGH] `CmsLegalPage` 자체 lp-head + 시드 body lp-head 중복 → 5페이지 제목 2번. **bounded fix**: PostSummary record+PostMapper.toSummary에 coverFocus 추가(목록 emit 라이브 확인)·CmsLegalPage가 body의 lp-head만 쓰고 .prose 대신 중립 래퍼(.legal-page가 타이포 전담)·stale 주석. **검증**: 백엔드 360+tests green·프론트 tsc 0·M21 변경파일 eslint 클린·security APPROVE(토큰 Entities.escape·시스템페이지 서버가드·object-position 숫자만, 0 blocking)·재검 후 0 blocker. 스모크: footer 3그룹·pages 토큰치환({{ 잔여 0)·5라우트 200·/about h1 1개·/api/posts coverFocus emit. **잔여**: 실배포 시각확인(5페이지 디자인·커버 포커스 4:3/16:9).

> **출처**: 운영자 라이브 확인 피드백(2026-06-16). M20 푸터/페이지 CMS·커버 크롭 사용 중 발견한 3가지.
>
> **결정 로그(2026-06-16 의논 확정)**:
> - **푸터 all-or-nothing 폴백 문제**: DB 그룹이 1개라도 생기면 기존 하드코딩 컬럼(콘텐츠·회사·이용안내)을 통째로 대체 → 그룹 추가 시 기존 메뉴 소멸. **해결: 기존 3컬럼을 DB 시드(V8)** → 처음부터 /admin/footer에서 전부 관리(추가=대체 아님). 콘텐츠 컬럼=**풀 수동 관리**(V2 기본 카테고리 car/it/news+리뷰 시드, 신규 카테고리 자동반영 아님 — 운영자 결정).
> - **법적/소개 페이지 코드 유지의 재배포 비용**: about/terms/privacy/contact/affiliate가 코드라 문구 수정마다 재배포 필요. **결정: CMS 전환 + 사업자정보 토큰**. **URL 유지**(/about·/terms… 그대로 — AdSense 심사·법적 캐노니컬·외부참조 SEO 안정성. /p/ 이전 비채택). 코드 라우트는 얇은 렌더러로 전환해 고정 slug의 CMS 페이지를 불러와 렌더. 사업자정보(개인정보책임자·이메일 등)는 본문 **`{{토큰}}`**으로 렌더 시 settings에서 치환 → 무재배포 편집 + 동적 주입 둘 다.
> - **커버 라이브러리 선택 크롭**: 라이브러리 이미지를 크롭해 새 파일로 구우면 복사본 누적. **결정 B: 포커스 지점(focal point) — 복사본 없이 글에 좌표만 저장**, 공개 `object-position` 적용(다비율 자동). "변경(업로드)"은 기존대로 실제 크롭(새 파일=그 글 커버). 커버는 16:9(상세·그리드)·4:3(작은 카드) 다비율 표시 — 안내 문구로 명시.

### M21.1 (푸터 시드) 기본 푸터 메뉴 DB 시드 — XS · **Flyway V8**
- **작업**: `V8__seed_footer.sql`(작성됨) — footer_group/footer_link에 콘텐츠(car/it/news+리뷰)·회사(소개/문의)·이용안내(약관/개인정보/제휴) 시드. 링크는 코드 라우트를 external_href(내부경로)로. SiteFooter 코드 변경 불필요(DB 채워지면 폴백 자동 해제·추가는 append).
- **AC**: [x] 시드 적용 후 /admin/footer에 3컬럼 노출·편집/순서변경(스모크: GET /api/footer 3그룹) · [x] 그룹 추가가 기존 대체 안 함 · [x] 공개 푸터 정상

### M21.2 (페이지 CMS) 법적/소개 5페이지 CMS 전환 + 사업자정보 토큰 — L · **Flyway V9**
- **작업(BE)**: `page.system` 컬럼(예약 페이지·삭제/슬러그변경 금지) + **5페이지 현재 내용 HTML 시드**(about/terms/privacy/contact/affiliate, 법적 내용 정확 보존). 토큰 치환 서비스 — `{{siteName}}`·`{{companyName}}`·`{{ceo}}`·`{{bizRegNo}}`·`{{email}}`·`{{phone}}`·`{{address}}`·`{{privacyOfficer}}`·`{{mailOrderNo}}` 등을 settings(branding·businessInfo)에서 렌더 시 치환(텍스트 이스케이프). 시스템 페이지 삭제/슬러그변경 가드(409/422).
- **작업(FE)**: /about·/terms·/privacy·/contact·/affiliate 라우트를 **CMS-백드 렌더러로 전환**(고정 slug fetch·현 디자인/CSS 유지·토큰 치환 적용·메타 유지). /admin/pages에 시스템 페이지 **배지·슬러그 잠금·삭제 비활성**(본문만 편집). 기존 사업자정보 동적주입(privacy/contact) → 토큰으로 대체.
- **AC**: [x] 5페이지 CMS에서 본문 편집·무재배포 반영 · [x] 토큰이 settings 값으로 치환(스모크: {{ 잔여 0) · [x] URL 유지·법적내용 보존(중복헤더 수정·디자인 실배포 시각확인) · [x] 시스템 페이지 삭제409/슬러그변경 차단(서버가드) · [x] 살균 통과(저장 1차+ProseBody 2차·토큰 escape) · [x] BE tests green

### M21.3 (커버 포커스) 라이브러리 선택 포커스 지점 + 안내 문구 — M · **Flyway V10**
- **작업(BE)**: `post.cover_focus_x`·`cover_focus_y`(또는 단일 `cover_focal` 문자열, 0~100%) 컬럼 + write/응답 DTO. NULL=중앙(50/50) 폴백.
- **작업(FE)**: 커버 ImagePicker "라이브러리에서 선택" 후 **포커스 지점 피커**(이미지 위 점 드래그, 복사본 미생성 — 좌표만 form에 저장). 공개 `CoverFallback`이 `object-position: x% y%` 적용. 커버 패널에 **안내 문구**: "권장 1600×900(16:9). 더 커도 됨(장축 1600px로 축소). 작은 카드에서는 4:3으로 위아래가 잘릴 수 있음." "변경(업로드)"은 기존 크롭 유지.
- **AC**: [x] 라이브러리 선택 후 포커스 지점 지정(복사본 0·좌표만) · [x] 공개 커버 object-position 반영(16:9·4:3 모두 — PostSummary coverFocus 추가로 카드도 동작, 라이브 emit 확인) · [x] 안내 문구 노출(1600×900·16:9·4:3 트림) · [x] BE tests green

### M21.4 [검증] — S
- **작업**: 독립 verifier + code-reviewer(+security: 페이지 토큰 치환 XSS·살균·시스템 페이지 가드). **⚠️ 교훈 반영: 멀티레인 시 공개+관리 API DTO 형태까지 사전 고정**(M20 푸터 5 blocker 재발 방지). 마이그레이션 V8/V9/V10 적용. 전 테스트 green.
- **AC**: [x] verifier 재검 후 통과 · [x] code-review 2건(BLOCKER PostSummary·HIGH 중복헤더)→수정 후 0 blocker · [x] 마이그레이션 V8/V9/V10 정상 적용(now at v10) · [x] 전 테스트 green(BE 360+·FE tsc/lint)

---


## M22 — 리뷰 시스템 데이터 기반 정합 + 헤더 리뷰 설정화  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-17, 단일 실행자·opus + code-review)**: 리뷰 허브 탭=데이터기반(리뷰있는 카테고리만)·헤더 리뷰 설정화. 단일 에이전트 BE+FE라 계약 슬립 없음. **검증**: 백엔드 365 tests green(신규 5: 리뷰카테고리·branding reviewNav)·프론트 tsc 0·M22 파일 eslint 클린·code-review APPROVE(0 blocker/high; MEDIUM substring 중복가드=한글BMP 안전 수용). 스모크/라이브: GET /api/reviews/categories=[car,it](뉴스·이슈 제외)·/reviews 탭=전체+자동차+IT·테크·헤더 '리뷰' 노출(설정 라벨)·branding reviewNav 기본 true/"리뷰". 스키마 변경 0(데이터기반·branding JSONB 코드기본값). **잔여**: 실배포 시각확인(리뷰 발행→탭 등장·헤더 이름변경/숨김).

> **출처**: 운영자 라이브 확인(2026-06-17). 리뷰 허브 탭에 리뷰 불가 카테고리(뉴스·이슈)까지 노출 + 헤더 `리뷰` 하드코딩.
>
> **결정 로그**:
> - 리뷰=글 **유형(REVIEW)**, 카테고리 아님(X-32 유지). `/category/reviews` 비채택(리뷰는 카테고리 교차 — "자동차 리뷰" 가능해야).
> - 리뷰 허브 탭 = **데이터 기반**(발행된 리뷰가 있는 카테고리만). 결정 ②(스키마 변경 없음·관리 0·"리뷰 발행하면 비로소 탭 등장"). ①(category.reviewable 플래그)은 빈 탭·관리부담으로 비채택.
> - 헤더 `리뷰` 항목 = **설정화(나)**: branding 설정에 노출 on/off + 이름 변경(예 "체험기"). 데이터기반 자동노출(가)은 이름변경 불가라 비채택.
> - 리뷰 그리드는 이미 `type=REVIEW`만 필터(reviews/page:101·156) — 무변경. 탭만 문제.

### M22.1 백엔드 — 리뷰 카테고리 조회 + 헤더리뷰 설정 — S
- **작업**: 공개 `GET /api/reviews/categories`(또는 /api/categories/with-reviews) → 발행된 리뷰(type=REVIEW·PUBLISHED) 보유 카테고리 `CategoryDto[]`(sortOrder). 스키마 변경 없음. + BrandingConfig에 `reviewNavEnabled`(기본 true)·`reviewNavLabel`(기본 "리뷰", ≤20) → PublicSettingsDto.branding·관리 branding write 정합. SecurityConfig permitAll 확인.
- **AC**: [x] 리뷰 보유 카테고리만 반환(스모크 car·it) · [x] branding에 reviewNav 필드 노출/저장(기본 true/"리뷰"·≤20 422) · [x] BE tests green(365)

### M22.2 프론트 — 탭 데이터기반 + 헤더 설정 소비 — S
- **작업**: `reviews/page.tsx` 탭=`[전체]+getReviewCategories()`. `SiteHeader` REVIEW_ITEM 하드코딩 제거→`branding.reviewNavEnabled`?라벨:숨김. `BrandTab`에 "리뷰 메뉴"(토글+이름). PublicBranding 타입 reviewNav 추가.
- **AC**: [x] 탭에 리뷰있는 카테고리만(라이브: 전체+자동차+IT·테크) · [x] 헤더 리뷰 노출/이름 설정 반영(null branding 안전 폴백) · [x] tsc/build green

### M22.3 [검증] — XS
- **작업**: code-review(+공개 DTO 계약 점검). 전 테스트 green.
- **AC**: [x] code-review APPROVE · [x] 0 blocker · [x] green

## M23 — 카테고리 레이아웃 개편 (글목록 블록 + 그리드/리스트 + 빌더 기본블록)  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-17, 단일 실행자·opus + code-review)**: 카테고리 기본 피드를 `postList` 블록화(그리드/리스트·페이지네이션·태그필터)·빌더 기본블록(빈화면 제거·삭제가능)·서브탭 항상노출·태그/리뷰 연속그리드. **검증**: 백엔드 tests green(신규 postList 4건)·프론트 tsc 0·next build green·M23 파일 eslint 클린·code-review APPROVE(0 blocker/high; MEDIUM 태그필터 빈상태 안내 분기→수정 완료). 스모크/라이브: 카테고리 기본=리스트(.feed)·서브탭 노출·reviews 단일그리드·홈 회귀 0(postList는 카테고리 빌더에만). 스키마 변경 0. ⚠️ 기존 빈 레이아웃 카테고리는 새 기본 리스트로 표시(그리드 전환 가능). **잔여**: 실배포 시각확인(빌더 블록 추가/순서·그리드↔리스트·페이지네이션·태그필터).

> **출처**: 운영자 라이브 확인(2026-06-17). 카테고리 레이아웃 빌더가 "빈 화면=기본목록"이라 오해 + 기본 그리드 전용 + 레이아웃 모드 서브탭/페이지네이션 미흡.
>
> **결정 로그**:
> - 카테고리 기본 피드를 **블록화**("글목록"/`postList`). 빌더 열면 **기본으로 이 블록이 들어있음**(빈 화면 아님). 홈빌더처럼 블록 추가·드래그 순서변경.
> - 글목록 블록 **표시방식 = 그리드 | 리스트**(드롭다운, **기본 리스트**). 그리드=카드그리드(GCard)·리스트=썸네일+제목+발췌 가로행. ⚠️ 기존 빈 레이아웃 카테고리는 새 기본 리스트로 표시(카테고리별 그리드 전환 가능).
> - 글목록 블록 **삭제 가능**(순수 랜딩페이지 구성 가능). 빈 레이아웃 = 코드에서 `[postList(list)]` 1개로 암묵 해석.
> - 서브탭(#2): 레이아웃 모드에서도 **항상 노출**. 태그 클릭 → `?tag` → 글목록 블록 필터(M20.2 숨김 제거).
> - 페이지네이션(#3): **글목록 블록이 페이지네이션**(메인 목록). 보조 블록(hero/랭킹/그리드)은 고정개수.
> - #1 "3:1 갭": 글목록 블록=연속 그리드(광고 split 제거). **태그·리뷰 페이지도** slice(0,4)+AdInline+slice(4) → 연속 그리드로 수정(AdInline null 잔재).
> - 스키마 변경 0(category.layout JSONB·블록 타입 추가만).

### M23.1 백엔드 — postList 블록 검증 — XS
- **작업**: LayoutBlockValidator에 `postList` 타입 + opts 화이트리스트(`display` ∈ grid|list, 선택 title) 추가. 홈/카테고리 공유 검증. 테스트.
- **AC**: [x] postList 블록 저장/검증·허용외 opts/display 422 · [x] BE tests green

### M23.2 프론트 — postList 블록 + 빌더 기본블록 + 공개 렌더 — M~L
- **작업**: 
  - 공개 블록 `PostListBlock`(신규): 카테고리 글 목록, `display` 그리드/리스트, **페이지네이션(?page)·태그필터(?tag)**. 동적(Suspense+searchParams). 연속 그리드(광고 split 없음).
  - `category/[slug]/page.tsx`: 레이아웃 비어도 **암묵 [postList(list)]** 렌더. 서브탭 항상 노출(태그클릭→?tag→postList 필터). 레이아웃 블록 순서 렌더하되 postList만 searchParams 동적 주입.
  - 관리 빌더(LayoutBuilder/CATALOG): postList 블록 추가 가능(표시방식 드롭다운). 카테고리 레이아웃 열면 기본 postList 1개 표시(빈 화면 제거). 삭제 가능.
  - 부수: 태그·리뷰 페이지 연속 그리드(slice/AdInline split 제거).
- **AC**: [x] 빌더에 기본 글목록 블록 표시·추가/순서변경 · [x] 그리드/리스트 전환 · [x] 페이지네이션·서브탭 필터 동작 · [x] 태그·리뷰 갭 제거(단일 연속 그리드) · [x] tsc/build green

### M23.3 [검증] — XS
- **작업**: code-review(+공개 DTO/블록 계약). 전 테스트 green.
- **AC**: [x] code-review 0 blocker(MEDIUM 1→수정) · [x] green

---

## M24 — 미디어 라이브러리 독립 관리 페이지  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-25, team 2워커 — backend(sonnet)/frontend(opus) 파일소유 레인)**: 에디터 모달(M13)로만 접근하던 미디어 라이브러리를 사이드바 "관리"의 독립 페이지로 승격. **백엔드(PR A)**: `PATCH /media/{id}/alt`(sanitizeAlt=script/style+태그+제어문자 제거·trim·500캡·빈값 null·미존재 404·빈바디 422), `GET /media?sort&format`(sort=new/old/name/size **화이트리스트 switch**·format `=:format` 바인딩·findPage/countPage 동일 WHERE로 count 정합), `GET /media/stats`(count+SUM(size_bytes) **base 합산·참조 스캔 0**). **프론트(PR B)**: 독립 라우트 `admin/media-library/page.tsx`(통계 **2카드**·검색·포맷필터·정렬4종·더보기) + 상세 드로어 `MediaDrawer.tsx`(미리보기·메타칩·alt 편집(updateAlt)·URL 복사·다운로드·삭제 409가드·북마크) + nav-config 미디어 메뉴 + `lib/admin` updateAlt·getMediaStats + 에디터 `.lib-modal` 920px·4컬럼 확대(Modal className prop). **검증**: 백엔드 **416 tests green**(신규 20: alt 5·sort/format 4·stats 2·size 순서 1·MediaServiceAlt 8)·프론트 tsc 0·build green·**verifier APPROVE·security blocking 0**·계약 정합(BE↔FE) lead 직접 확인(M20 교훈 반영). **결정 준수**: 사용중/미사용·사용처 제외(성능 핫스팟 회피)·총용량 base 합산. **부수**: M24.6 태그 한글 IME 가드(이미 적용). **deviation(타당)**: 독립 페이지는 useMediaLibrary(에디터 전용) 대신 listMedia 직접 페이징(서버 sort/format 정직 연동), Modal에 className prop 추가(.modal.wide 보존). **잔여(실배포)**: 실 브라우저 — 페이지/드로어/alt 저장/에디터 모달 시각. **후속 backlog**: 업로드 경로(M13 AdminUploadController) alt 살균 일관화(정보성·출력 전부 이스케이프/Jsoup 재살균이라 비차단).

> **출처**: 운영자 요청(2026-06-25) + 디자인 시안 직접 작성(`doc/reference/admin/media-library.html` + `assets/media-library.js`, 사이드바 "미디어" 메뉴 10개 html 반영, 에디터 라이브러리 모달 확대). 현재 미디어 라이브러리는 **에디터 안 모달**(M13)로만 접근 가능 → 사이드바 "관리" 그룹에 **독립 관리 페이지**로 승격. 모든 글의 업로드 이미지를 한 곳에서 검색·필터·정렬·상세관리(alt 편집·URL 복사·사용처 확인·삭제).
>
> **기존 자산(M13/M14/M17)으로 재사용 — 신규는 "독립 페이지 셸 + 상세 드로어 + alt 수정 API"가 핵심**. 리스크 낮음.
>
> **PR 2건 분할 예정**:
> - **PR A — 백엔드(미디어 API 확장, 마이그레이션 ✗)**: M24.1~M24.2
> - **PR B — 프론트(독립 페이지 + 드로어 + 에디터 모달 확대 + 태그 IME 버그픽스)**: M24.3~M24.6
>
> **결정 로그(2026-06-25)**:
> - **사용 중/미사용·사용처 기능 = 제외(스코프 아웃, 운영자 결정 2026-06-25)**. 판정에 필요한 참조 스캔(전 글 본문 substring, 인덱스 불가 `LIKE '%url%'`)이 **콘텐츠 누적 시 유일한 성능 핫스팟**이라 미래 비용 대비 비채택. M13-D2b(프론트 본문 스캔)는 본문 없는 독립 페이지에선 불가했고, 백엔드 `findReferenceTexts()` 재활용도 스케일에서 무거움. **시안의 셀 '사용 중' 배지·'미사용' 통계 카드·사용여부 필터·드로어 '사용 중인 글' 섹션은 모두 이번 스코프 제외**. 향후 재도입 시 **M14 GC 스캔에 사용여부를 `media` 캐시 컬럼으로 적재(eventual consistency)** 하는 경로 권장 — 요청마다 실시간 참조 스캔은 비채택.
> - **통계 = 전체 개수 + 총 용량 2지표만**(가벼운 집계, 참조 스캔 없음). **총 용량 = `SUM(media.size_bytes)`** — 결정(2026-06-25, "base만 합산"): `size_bytes`는 **base 변환본 1개 크기만** 기록(`AdminUploadController.java:209-211`·`Media.java:51`)이고 썸네일 등 변형 파일 크기는 DB 미보관(`variants`는 URL 맵뿐) → **합산은 base만**(변형 미포함이라 실 디스크보다 작게 나옴). 카드 라벨은 '대표 용량' 의미로 정직하게. 변형까지 정확 집계(업로드 시 전 변형 합 기록 + 과거분 백필)는 작업 대비 효용 낮아 비채택.
> - **alt 수정 = `PATCH /api/admin/media/{id}/alt`**(M17 북마크 PATCH 패턴 복붙). 살균=**텍스트만**(태그 금지·trim). 기존 미디어 alt 수정 API 부재 보강.
> - **정렬·포맷 필터 = 서버 파라미터**(`?sort=new|old|name|size`, `?format=webp|avif|original`). 클라 필터는 페이징과 어긋나므로 비채택 — 기존 `q`·`bookmarked` 필터 패턴(M13/M17) 확장.
> - **UI 자산 재사용**: `useMediaLibrary` 훅·`lib/admin/media.ts`·`upload.ts`·업로드/삭제 모달·`.lib-*` CSS·셀 컴포넌트는 그대로. 신규는 페이지 라우트·통계 스트립·필터/정렬 셀렉트·**상세 드로어**(미리보기·메타칩·alt편집·URL복사·다운로드·사용처 링크).
> - **에디터 라이브러리 모달 확대**(시안 반영): `560px → 920px`·4컬럼 그리드·반응형. 시안의 `editor.html`/`editor-media.html` 변경을 실제 `admin.css` `.lib-modal`에 이식.
> - **부수 버그픽스(태그 IME)**: 운영자가 "마이너해서 한 PR에 묶자" 요청(2026-06-25) → 별도 PR 아닌 PR B에 포함. `TagInput.tsx` 한글 조합 중 Enter 중복 커밋 가드(`e.nativeEvent.isComposing` early-return) — **이미 수정 적용됨**(타입체크 통과, 실 브라우저 IME 확인만 잔여).
> - **레퍼런스 잔재 주의**(tasks.md §0 규칙): 시안의 데모 썸네일(SVG 그라데이션)·CDN URL(`cdn.wowinfo.kr`)·하드코딩 통계는 **레이아웃 기준으로만** 사용. 실 구현은 `media.variants`·실제 URL·백엔드 집계.

### M24.1 백엔드 — alt 수정 API + 목록 정렬/포맷 필터 — S · PR A
- **작업**: 
  - `PATCH /api/admin/media/{id}/alt` — `AdminMediaController`에 메서드 추가(EDITOR↑·CSRF MUTATING), `MediaService.setAlt(id, alt)`(살균=텍스트만·trim·길이캡). 빈 바디 422(북마크 패턴).
  - `GET /api/admin/media`에 `sort`(new|old|name|size, 기본 new)·`format`(webp|avif|original 등) 파라미터 추가. `MediaRepositoryImpl` ORDER BY 분기 + WHERE format 절. 기존 `q`·`bookmarked`·페이징과 AND 합성.
- **AC**: [ ] alt PATCH 멱등·살균·빈바디 422 · [ ] sort 4종·format 필터·기존 필터와 합성 정합 · [ ] count 동일 정합 · [ ] 백엔드 tests green(신규 alt 2·sort/format 3)

### M24.2 백엔드 — 미디어 통계 API(전체 개수·총 용량) — XS · PR A
- **작업**: `GET /api/admin/media/stats` — `count(*)` + `SUM(size_bytes)`(base 합산) 2지표. 단일 집계 쿼리(**참조 스캔 없음** — 사용여부·사용처는 스코프 제외, 결정 로그). 빈 테이블이면 0/0.
- **AC**: [ ] 전체 개수·총 용량(MB) 정확(base 합산) · [ ] 참조 스캔 미수행(가벼운 집계만) · [ ] 백엔드 tests green(stats 1)

### M24.3 프론트 — 독립 라우트 + 페이지 셸 + 통계/필터/정렬 — M · PR B
- **작업**: 
  - `app/(admin)/admin/media-library/page.tsx`(신규) — 통계 스트립(**2카드: 전체 개수·총 용량**)·툴바(검색·**포맷 필터**·정렬 셀렉트)·그리드·더보기. `useMediaLibrary`(editor=null)·`listMedia`·신규 stats API 소비. (사용여부 필터·미사용 카드 없음 — 스코프 제외.)
  - `components/admin/nav-config.tsx` "관리" 그룹에 `{ href:"/admin/media-library", label:"미디어", icon:<IconImage/> }` 추가(시안 사이드바와 동일 위치 = 홈 구성 위).
  - `lib/admin/media.ts`: `listMedia` 파라미터에 `sort`·`format` 추가, `getMediaStats()`·`updateAlt(id,alt)` 신규 함수.
  - CSS: 시안 `.ml-*`(통계·그리드·드로어) → `admin.css` 이식(또는 페이지 스코프). 시안 통계 4그리드 → 2그리드.
- **AC**: [ ] 사이드바 "미디어" 메뉴 진입·active 표시 · [ ] 통계 2카드·검색·포맷 필터·정렬(4종)·더보기 동작(서버 파라미터 연동) · [ ] 빈/검색없음 상태 분기 · [ ] tsc/build green

### M24.4 프론트 — 상세 드로어(alt 편집·URL 복사·다운로드·사용처) — M · PR B
- **작업**: 셀 클릭 → 우측 슬라이드 드로어(시안 `.ml-drawer`). 미리보기·메타칩(포맷/치수/용량/날짜)·**alt 인풋(onChange→`updateAlt` PATCH·토스트)**·URL readonly+복사(clipboard)·다운로드(`<a download>`)·삭제(기존 `deleteMedia` 409 가드 재사용). 북마크 토글(M17)도 드로어/셀에 노출. (시안의 '사용 중인 글' 섹션·'사용 중' 배지는 스코프 제외.)
- **AC**: [ ] 드로어 열기/닫기(Esc·오버레이) · [ ] alt 편집 저장·반영 · [ ] URL 복사·다운로드 · [ ] 삭제 시 백엔드 409(다른 글에서 참조 중)→경고 토스트 / 미참조→삭제·드로어 닫힘 · [ ] tsc/build green

### M24.5 프론트 — 에디터 라이브러리 모달 확대 — XS · PR B
- **작업**: 시안 `editor.html`/`editor-media.html`의 `.lib-modal` 변경(`max-width:920px`·`width:94vw`·4컬럼·반응형 3/2컬럼)을 실제 `admin.css`에 이식. 기능 변경 없음(레이아웃만).
- **AC**: [ ] 에디터 라이브러리 모달 폭 확대·4컬럼·모바일 반응형 · [ ] 기존 선택/업로드/삭제 회귀 0 · [ ] build green

### M24.6 버그픽스 — 태그 입력 한글 IME 중복 — XS · PR B · ✅ 적용됨
- **작업**: `components/admin/editor/TagInput.tsx` Enter/쉼표 핸들러에 `if (e.nativeEvent.isComposing) return;` 가드 추가. 조합 중 마지막 음절이 별도 태그로 중복 커밋되는 이슈(예: "경제"→`[경제][제]`) 방지.
- **AC**: [x] 코드 수정·타입체크 통과 · [ ] 실 브라우저 "경제+Enter→#경제 단일 칩" 확인(실배포/로컬)

### M24.7 [검증] — S
- **작업**: 독립 verifier + code-reviewer(+security: alt 살균·사용처 URL 매칭). 백엔드 cleantest·프론트 tsc/build green 재현. PR A/B 각 머지 전.
- **AC**: [x] verifier APPROVE · [x] code-review 0 blocker(code-reviewer 무응답→lead 직접 검토 대체) · [x] 전 테스트 green(백엔드 416·security blocking 0)

---

## M25 — 작성자 필명 목록 + 에디터 콤보박스 선택  ✅ 코드 완료(검증됨·실배포 시각확인 권장)

> **완료 요약(2026-06-25, team 2워커 — backend(sonnet)/frontend(opus) 파일소유 레인)**: 계정별 필명 목록 등록·관리 + 에디터 datalist 선택. **백엔드**: `V3__admin_user_pen_names.sql`(JSONB), `PenNames` 카리어(`StringList`/category.sub_tags 패턴·전용 컨버터 등록), `AdminUserPublic.penNames`(GET `/me`·`/users` 자동 노출·null→`List.of()`), `UserUpdateRequest.penNames`, `normalizePenNames`(제어문자/trim/빈값/중복 제거·삽입순서 유지·≤60·cap 20 → 초과 422·null=기존값 유지). **프론트**: `UserModal` 작성자 프로필에 `PenNameInput`(필명 pill·IME 가드·20개 입력 가드), `SidePanels` 작성자명 input→`<datalist>`(`useAuth().user.penNames` 재사용·중복 fetch 0), 생성 모달 제외(편집 전용). **검증**: 백엔드 **424 tests green**(신규 8: penNames 저장/검증/cap/노출·`me_exposesPenNames`)·프론트 tsc 0·build green·**verifier APPROVE**·code-review는 무응답→**lead 직접 검토**(normalizePenNames 견고·`AdminUserPublic.from` 정합·출력 XSS는 authorName과 동일 React 이스케이프 안전)·0 blocker. **결정 준수**: V3 신규(baseline 불수정)·PUT `/me` penNames 미추가·datalist 선택+자유입력·authorName 저장 흐름 불변. **부수(공개 글 페이지)**: X 공유 URL `twitter.com`→`x.com`, 커버 이미지 `<figcaption>`(alt 시각 노출) 제거(`<img alt>` 접근성은 유지). **잔여(실배포)**: 계정편집 필명 CRUD·에디터 datalist 선택/직접입력·발행 Byline 정합 시각 확인.

> **출처**: 운영자 요청(2026-06-25). M19.8 글별 작성자명 override는 매 글마다 자유 텍스트로 입력 → 자주 쓰는 필명을 계정에 등록해두고 글 작성 시 콤보박스로 선택. **글 저장(`post.author_name`)은 M19.8 그대로**, "필명 목록" 도메인 + datalist UI만 신규.
>
> **결정 로그(2026-06-25)**:
> - **관리 주체 = SUPER_ADMIN 계정편집(UserModal)**. EDITOR self-profile 신설 비채택(소수 운영·작업 최소). 단 에디터 콤보박스는 본인(로그인) 필명을 `GET /api/admin/me`로 가져온다.
> - **콤보박스 = HTML `<datalist>`**(`input list=`). 선택+자유입력 호환·네이티브·접근성 양호. custom 콤보박스 비채택(작업 대비 효용).
> - **스키마 = `admin_user.pen_names` JSONB 배열(V3)**. 별도 테이블 비채택(단순 문자열 목록·`category.subTags` JSONB 선례). ⚠️ **V1 baseline 수정 금지(Flyway 체크섬)** — 신규 V3로 `ADD COLUMN`(현재 마이그레이션은 V1/V2뿐, 다음=V3).
> - **노출 경로 = `AdminUserPublic` projection에 `penNames` 추가** → `GET /me`(에디터)·`GET /users`(계정편집) 양쪽 자동 노출. **신규 엔드포인트 0**.
> - **저장 경로 = `PUT /api/admin/users/{id}`**(`UserUpdateRequest`)에 `penNames`(SUPER_ADMIN). `PUT /me`엔 미추가(관리 주체 결정).
> - **글 저장 = M19.8 `author_name` 그대로**(콤보박스는 input에 목록 제안만·자유입력 유지·≤60 정규화 동일).

### M25.1 백엔드 — V3 + penNames 도메인/검증/노출 — S
- **작업**: `V3__admin_user_pen_names.sql`(`admin_user.pen_names JSONB NOT NULL DEFAULT '[]'`, V1 baseline 불수정). `AdminUser.penNames`(List<String> JSONB — `category.subTags`/`UrlMap` 매핑 패턴 따름). `AdminUserPublic` projection에 `penNames` 추가(`AdminMeService.me`·`AdminUserService.list` 매핑). `UserUpdateRequest`에 `penNames` 추가, `AdminUserService.update` 정규화·검증(각 trim·제어문자 제거·≤60·빈값 제거·중복 제거·배열 cap 예 20 — `normalizeAuthorName` 패턴 재사용). 테스트.
- **AC**: [ ] V3 적용·`pen_names` 기본 `[]` · [ ] PUT users `penNames` 저장·검증(≤60·중복/빈값 제거·cap) · [ ] GET `/me`·`/users` 응답 `penNames` 노출 · [ ] BE tests green

### M25.2 프론트 — 계정편집 필명 관리 + 에디터 datalist — M
- **작업**: `lib/admin/users.ts` `AdminUserPublic`·`UserUpdateRequest`에 `penNames: string[]`, me 클라이언트(`GET /api/admin/me`)에 `penNames`(없으면 신설). `UserModal` "작성자 프로필" 섹션에 **필명 목록 관리 UI**(pill 추가/삭제·Enter 추가, `TagInput` 패턴 재사용·상태 `penNames: string[]`). `SidePanels` authorName input → **`<datalist>` 연결**(옵션=본인 `me.penNames`, 에디터 마운트 시 `GET /me` fetch·자유입력·≤60 유지·미입력=계정명 폴백 동일).
- **AC**: [ ] 계정편집에서 필명 추가/수정/삭제·저장 · [ ] 에디터 작성자명에 본인 필명 드롭다운 + 직접입력 · [ ] 선택/자유입력 모두 글 저장·공개 Byline 정합 · [ ] tsc/build green

### M25.3 [검증] — S
- **작업**: verifier + code-reviewer(+필요 시 security: penNames 정규화·권한 경계). BE cleantest·FE tsc/build green 재현.
- **AC**: [ ] verifier APPROVE · [ ] code-review 0 blocker · [ ] green
