# 포털 작업 규칙

설계 기준은 `../docs/architecture.md`. 작업 전에 읽는다.

## 스택
Next.js 16 (App Router) / TypeScript / Tailwind 4 — AAD System과 같다.
Next.js 16은 예전 버전과 다르다 (`params`는 Promise, `middleware` → `proxy`). 코드를 쓰기 전에 `node_modules/next/dist/docs/`에서 해당 문서를 확인한다.

## 절대 규칙
- 저장소가 공개 상태다. `src/data/` 에는 지어낸 데이터만 — 실제 직원·건축주·금액·연락처·메일·도면을 넣지 않는다
- 예외는 실제 프로젝트 일정·할 일·문서뿐이고 **암호문으로만** 올린다: 평문은 `private/`(git 제외 — `data.json` 일정, `docs.config.json` 문서 위치), `npm run seal` 로 잠근 `src/data/sealed.json`·`public/sealed/*.bin` 만 커밋. 접속 코드 `private/access-code.txt`·문서 키 `private/docs-key.txt` 는 저장소·번들·커밋 메시지 어디에도 넣지 않는다. 주민번호·계좌는 문서 쪽에도 넣지 않는다
- 문서 분류·위계는 `scripts/seal.mjs` 의 `GROUPS`·`TIERS`·`TAG_RULES`(위키 tags)·`LOCAL_RULES`(로컬 폴더) 한 곳에서만 고친다 — 위키 작성 규칙 6절과 같이 맞춘다. 문서별 예외(제목·위계·설명·순서)는 위키 frontmatter(`portal`·`portal_order`·`summary`) 또는 `private/docs.config.json` overrides
- 데모 프로젝트 코드는 순번 11~19 (실제 코드와 겹치지 않게)
- 모듈 목록·상태는 `src/lib/modules.ts` 한 곳에서만 고친다
- API 키는 서버 코드에만. 클라이언트 번들과 저장소에 넣지 않는다
- 원본 파일(DWG·3DM 등)은 덮어쓰지 않는다. 수정 결과는 새 버전으로
- 고객 자료를 외부 변환·저장 서비스로 보내지 않는다
- 민감정보(주민번호·급여·계좌)는 3단계 전까지 다루지 않는다

## 명령어
npm run dev / npm run build

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
