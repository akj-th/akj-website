// 실제 프로젝트 데이터를 접속 코드로 잠근다. 저장소에는 암호문만 올라간다.
//
//  - private/data.json        일정·할 일 (git 제외)        → src/data/sealed.json (접속 코드로 잠금, 번들에 들어감)
//  - private/docs.config.json 프로젝트별 문서 위치 (git 제외) → public/sealed/*.bin (문서마다 하나, 열 때 받아서 푼다)
//  - private/access-code.txt  접속 코드 (git 제외) — 없으면 새로 만든다
//  - private/docs-key.txt     문서 키 (git 제외) — 문서는 이 키로 잠그고, 키는 sealed.json 안(접속 코드로 잠긴 쪽)에 넣는다
//
// 문서 암호화는 내용이 같으면 결과도 같게(IV = 내용의 HMAC) 해서, 안 바뀐 문서는 다시 커밋되지 않는다.
//
// 실행: npm run seal            (지금 코드로 다시 잠금 — 문서를 고친 뒤에도 이것)
//       npm run seal -- --new   (접속 코드와 문서 키를 새로 만들기)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("private");
const out = path.resolve("src/data/sealed.json");
const docsOut = path.resolve("public/sealed");
const ITER = 600_000;
// 헷갈리는 0·O·1·I 는 뺀다
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// 브라우저 쪽(src/lib/private.ts)과 같은 규칙 — 대소문자·공백·하이픈 무시
const normalize = (s) => s.trim().toUpperCase().replace(/[\s-]/g, "");
const renew = process.argv.includes("--new");

function secret(file, make) {
  const f = path.join(dir, file);
  if (!renew && fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim();
  const v = make();
  fs.writeFileSync(f, `${v}\n`);
  return v;
}

const code = secret("access-code.txt", () => {
  const raw = Array.from({ length: 8 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");
  const c = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  console.log(`새 접속 코드: ${c}  (private/access-code.txt)`);
  return c;
});
const docsKey = Buffer.from(secret("docs-key.txt", () => crypto.randomBytes(32).toString("base64")), "base64");
const ivKey = crypto.createHash("sha256").update("akj-doc-iv").update(docsKey).digest();

// ── 문서 모으기 ───────────────────────────────────────────────
// 분류는 손으로 목록을 만들지 않고 위치와 tags 로 정한다. 새 문서는 규칙에 맞는 곳에 두면 저절로 들어온다.
//   위키: 프로젝트 노트 → 프로젝트 / 하위 작업 페이지 → tags 로 분류
//   로컬 프로젝트 폴더: 폴더로 분류 (아래 LOCAL_RULES)
export const GROUPS = ["프로젝트", "요강·지침", "현장", "조사·사례", "설계", "회의", "기타"];
const TAG_RULES = [
  [/체크리스트|요강|지침/, "요강·지침"],
  [/답사|현장/, "현장"],
  [/사례|조사|리서치|스터디/, "조사·사례"],
  [/설계|아이디어|컨셉|면적표/, "설계"],
  [/회의/, "회의"],
];
const LOCAL_RULES = [
  [/^_PROJECT\.md$/, "프로젝트"],
  [/^00 ADMIN\/00 RFP·제공자료\/.+\.(pdf|docx|md)$/i, "요강·지침"],
  [/^01 DATA\/01 SITE\/[^/]+\.(md|pdf|png|jpe?g)$/i, "현장"], // 사진 폴더(하위 폴더)는 빼고 위치도 등 맨 위 파일만
  [/^01 DATA\/03 RESEARCH\/.+\.(md|pdf)$/i, "조사·사례"],
  [/^01 DATA\/04 PAMPHLET\/.+\.(md|pdf)$/i, "현장"],
  [/^01 DATA\/05 RFP TEXT\/.+\.md$/i, "요강·지침"],
  [/^02 DESIGN\/.+\.md$/i, "설계"],
];
const KIND = { md: "md", pdf: "pdf", png: "img", jpg: "img", jpeg: "img", docx: "file", xlsx: "file", hwp: "file" };
const MAX = 15 * 1024 * 1024;

function walk(root, rel = "") {
  const res = [];
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) res.push(...walk(root, r));
    else res.push(r);
  }
  return res;
}

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const tags = /^tags:\s*\[(.*)\]/m.exec(m[1])?.[1] ?? "";
  return { tags: tags.split(",").map((t) => t.trim()).filter(Boolean) };
}

const titleOf = (text, file) => /^#\s+(.+)$/m.exec(text.replace(/^---[\s\S]*?\n---/, ""))?.[1].trim() ?? path.basename(file).replace(/\.[^.]+$/, "");
// 같은 분류 안 순서: 위키 작업 페이지 → 로컬 md → 원본 파일, 그다음 제목순
const ORDER = (d) => (d.path.startsWith("위키") ? 0 : d.kind === "md" ? 1 : 2);

// 목록 제목: docs.config.json 의 titles > (파일명에 한글이 없으면) 문서 첫 # 제목 > 파일명
function collect(cfg) {
  const items = [];
  const add = (abs, where, rel, group, key = rel) => {
    const stat = fs.statSync(abs);
    const ext = path.extname(abs).slice(1).toLowerCase();
    if (!KIND[ext] || stat.size > MAX) return;
    const buf = fs.readFileSync(abs);
    let g = group;
    const base = path.basename(abs).replace(/\.[^.]+$/, "");
    let title = cfg.titles?.[key] ?? base;
    if (ext === "md") {
      const text = buf.toString("utf8");
      if (!cfg.titles?.[key] && !/[가-힣]/.test(base)) title = titleOf(text, abs);
      if (!g) {
        const tags = frontmatter(text).tags.join(" ");
        g = TAG_RULES.find(([re]) => re.test(tags))?.[1] ?? "기타";
      }
    }
    items.push({ buf, meta: { title, group: g ?? "기타", kind: KIND[ext], path: `${where}/${rel}`, alias: path.basename(abs).replace(/\.[^.]+$/, ""), updated: stat.mtime.toISOString().slice(0, 10), size: stat.size } });
  };
  if (cfg.note) add(cfg.note, "위키", path.basename(cfg.note), "프로젝트", "note");
  if (cfg.vault) for (const f of fs.readdirSync(cfg.vault)) if (f.endsWith(".md")) add(path.join(cfg.vault, f), "위키", `${path.basename(cfg.vault)}/${f}`, null, f);
  if (cfg.local)
    for (const rel of walk(cfg.local)) {
      if (cfg.exclude?.includes(rel)) continue;
      const g = LOCAL_RULES.find(([re]) => re.test(rel))?.[1];
      if (g) add(path.join(cfg.local, rel), "프로젝트 폴더", rel, g);
    }
  return items;
}

function sealDoc(buf) {
  const iv = crypto.createHmac("sha256", ivKey).update(buf).digest().subarray(0, 12);
  const c = crypto.createCipheriv("aes-256-gcm", docsKey, iv);
  const file = Buffer.concat([iv, c.update(buf), c.final(), c.getAuthTag()]);
  const name = `${crypto.createHash("sha256").update(file).digest("hex").slice(0, 24)}.bin`;
  return { name, file };
}

const data = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
const cfgFile = path.join(dir, "docs.config.json");
const docsCfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, "utf8")) : {};
fs.mkdirSync(docsOut, { recursive: true });
const keep = new Set();
data.docs = {};
for (const [codeNo, cfg] of Object.entries(docsCfg)) {
  data.docs[codeNo] = collect(cfg)
    .map(({ buf, meta }) => {
      const { name, file } = sealDoc(buf);
      keep.add(name);
      const dst = path.join(docsOut, name);
      if (!fs.existsSync(dst)) fs.writeFileSync(dst, file);
      return { id: name.slice(0, 12), file: name, ...meta };
    })
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || ORDER(a) - ORDER(b) || a.title.localeCompare(b.title, "ko"));
}
for (const f of fs.readdirSync(docsOut)) if (f.endsWith(".bin") && !keep.has(f)) fs.rmSync(path.join(docsOut, f));
data.docsKey = docsKey.toString("base64");

// ── 일정·문서 목록 잠그기 ─────────────────────────────────────
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(normalize(code), salt, ITER, 32, "sha256");
const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
// WebCrypto AES-GCM 은 인증 태그가 암호문 끝에 붙어 있기를 기대한다
const ct = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final(), cipher.getAuthTag()]);
const sealed = {
  v: 1,
  iter: ITER,
  salt: salt.toString("base64"),
  iv: iv.toString("base64"),
  ct: ct.toString("base64"),
  // 정적 내보내기에서 /projects/[code] 페이지를 미리 만들려고 코드 번호만 평문으로 둔다
  codes: data.projects.map((p) => p.code),
};
fs.writeFileSync(out, `${JSON.stringify(sealed)}\n`);
const nDocs = Object.values(data.docs).reduce((t, l) => t + l.length, 0);
console.log(`잠금 → ${path.relative(process.cwd(), out)} (프로젝트 ${sealed.codes.join(", ")}) · 문서 ${nDocs}개 → public/sealed/`);
for (const [c, list] of Object.entries(data.docs)) {
  const by = Object.groupBy(list, (d) => d.group);
  console.log(`  ${c}: ${GROUPS.filter((g) => by[g]).map((g) => `${g} ${by[g].length}`).join(" · ")}`);
}
