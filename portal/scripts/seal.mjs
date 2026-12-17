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
// 위계(tier)는 세 단계다.
//   핵심   — 먼저 볼 문서. 위키 frontmatter `portal: 핵심` + `portal_order: n` (프로젝트 노트는 기본 핵심)
//   스터디 — 정리된 분석. 위키 작업 페이지 기본값, 로컬 조사 리포트
//   원자료 — 요강 원문·리서치 노트·전사·스캔. 목록에서 접혀 있다
//   숨김   — 포털에 안 올린다(옛 작성본 등). `portal: 숨김` 또는 LOCAL_RULES
// 목록 한 줄 설명은 frontmatter `summary:` > docs.config.json overrides > 문서 첫 문단
export const GROUPS = ["프로젝트", "요강·지침", "대지·현장", "사람·맥락", "심사위원", "사례", "설계", "회의", "기타"];
export const TIERS = ["핵심", "스터디", "원자료"];
const TAG_RULES = [
  [/요약/, "프로젝트"],
  [/체크리스트|요강|지침/, "요강·지침"],
  [/심사위원/, "심사위원"],
  [/사례/, "사례"],
  [/대지|답사|현장/, "대지·현장"],
  [/맥락|리서치/, "사람·맥락"],
  [/설계|아이디어|컨셉|면적표/, "설계"],
  [/회의/, "회의"],
];
const LOCAL_RULES = [
  [/^_PROJECT\.md$/, "프로젝트", "숨김"], // 11-02 작성본 — 프로젝트 노트·체크리스트가 대신한다
  [/^00 ADMIN\/00 RFP·제공자료\/.+\.(pdf|docx|md)$/i, "요강·지침", "원자료"],
  [/^01 DATA\/01 SITE\/[^/]+\.(md|pdf|png|jpe?g)$/i, "대지·현장", "원자료"], // 사진 폴더(하위 폴더)는 빼고 위치도 등 맨 위 파일만
  [/^01 DATA\/03 RESEARCH\/reports\/.+\.md$/i, "사람·맥락", "스터디"],
  [/^01 DATA\/03 RESEARCH\/.+\.(md|pdf)$/i, "사람·맥락", "원자료"],
  [/^01 DATA\/04 PAMPHLET\/.+\.(md|pdf)$/i, "대지·현장", "원자료"],
  [/^01 DATA\/05 RFP TEXT\/.+\.md$/i, "요강·지침", "원자료"],
  [/^02 DESIGN\/.+\.md$/i, "설계", "스터디"],
  [/^02 DESIGN\/04 STUDY\/[^/]+\.(pdf|html)$/i, "설계", "스터디"], // 스터디 PDF·HTML (pptx 는 못 보니 PDF 로 낸 것만)
  [/^02 DESIGN\/01 CAD\/PDF\/[^/]+\.pdf$/i, "설계", "원자료"], // CAD 출력 확인 PDF
  [/^02 DESIGN\/02 3D\/[^/]+\.png$/i, "설계", "원자료"], // 3D 미리보기
];
const KIND = { md: "md", pdf: "pdf", html: "html", png: "img", jpg: "img", jpeg: "img", docx: "file", xlsx: "file", hwp: "file" };
const MAX = 15 * 1024 * 1024;
// MAX 를 넘는 PDF 는 이미지를 줄인 보기용 사본(같은 파일명)을 private/web/ 에 두면 그걸 올린다 (git 제외)
const webCopy = (abs) => path.join(dir, "web", path.basename(abs));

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
  const field = (k) => new RegExp(`^${k}:\\s*(.*)$`, "m").exec(m[1])?.[1].trim().replace(/^"(.*)"$/, "$1") || undefined;
  const tags = /^tags:\s*\[(.*)\]/m.exec(m[1])?.[1] ?? "";
  return {
    tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    portal: field("portal"),
    order: field("portal_order") ? Number(field("portal_order")) : undefined,
    summary: field("summary"),
    status: field("status"),
  };
}

const stripFm = (text) => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
const titleOf = (text, file) => /^#\s+(.+)$/m.exec(stripFm(text))?.[1].trim() ?? path.basename(file).replace(/\.[^.]+$/, "");

/** summary 가 없을 때 — 제목 다음 첫 콜아웃 본문이나 첫 문단에서 한 줄 */
function firstLine(text) {
  for (const raw of stripFm(text).split(/\r?\n/)) {
    const l = raw.replace(/^>\s*/, "").trim();
    if (!l || /^(#|\[!|```|\||---|- \[|!\[)/.test(l)) continue;
    const plain = l.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b ?? a).replace(/[*_`=]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
    if (plain.length < 12) continue;
    return plain.length > 110 ? `${plain.slice(0, 108)}…` : plain;
  }
  return undefined;
}

// 같은 분류 안 순서: portal_order → 위키 작업 페이지 → 로컬 md → 원본 파일 → 제목순
const ORDER = (d) => (d.path.startsWith("위키") ? 0 : d.kind === "md" ? 1 : 2);

// 제목: overrides.title > (파일명에 한글이 없으면) 문서 첫 # 제목 > 파일명
function collect(cfg) {
  const items = [];
  const ov = cfg.overrides ?? {};
  const add = (abs, where, rel, group, tier, key = rel) => {
    if (fs.statSync(abs).size > MAX && fs.existsSync(webCopy(abs))) abs = webCopy(abs);
    const stat = fs.statSync(abs);
    const ext = path.extname(abs).slice(1).toLowerCase();
    if (!KIND[ext] || stat.size > MAX) return;
    const buf = fs.readFileSync(abs);
    const o = ov[key] ?? {};
    const base = path.basename(abs).replace(/\.[^.]+$/, "");
    const meta = { title: o.title ?? base, group: o.group ?? group, tier: o.tier ?? tier, summary: o.summary, order: o.order, status: undefined };
    if (ext === "md") {
      const text = buf.toString("utf8");
      const fm = frontmatter(text);
      if (!o.title && !/[가-힣]/.test(base)) meta.title = titleOf(text, abs);
      if (!meta.group) meta.group = TAG_RULES.find(([re]) => re.test(fm.tags?.join(" ") ?? ""))?.[1] ?? "기타";
      meta.tier = o.tier ?? fm.portal ?? meta.tier;
      meta.order = o.order ?? fm.order;
      meta.summary = o.summary ?? fm.summary ?? firstLine(text);
      meta.status = fm.status;
    }
    if (meta.tier === "숨김") return;
    if (!TIERS.includes(meta.tier)) meta.tier = "스터디";
    items.push({ buf, meta: { ...meta, group: meta.group ?? "기타", kind: KIND[ext], path: `${where}/${rel}`, alias: base, updated: stat.mtime.toISOString().slice(0, 10), size: stat.size } });
  };
  if (cfg.note) add(cfg.note, "위키", path.basename(cfg.note), "프로젝트", "핵심", "note");
  if (cfg.vault) for (const f of fs.readdirSync(cfg.vault)) if (f.endsWith(".md")) add(path.join(cfg.vault, f), "위키", `${path.basename(cfg.vault)}/${f}`, null, "스터디", f);
  if (cfg.local)
    for (const rel of walk(cfg.local)) {
      if (cfg.exclude?.includes(rel)) continue;
      const rule = LOCAL_RULES.find(([re]) => re.test(rel));
      if (rule) add(path.join(cfg.local, rel), "프로젝트 폴더", rel, rule[1], rule[2]);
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
    .sort(
      (a, b) =>
        TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) ||
        (a.tier === "핵심" ? (a.order ?? 99) - (b.order ?? 99) : 0) ||
        GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) ||
        (a.order ?? 99) - (b.order ?? 99) ||
        ORDER(a) - ORDER(b) ||
        a.title.localeCompare(b.title, "ko"),
    );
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
  for (const t of TIERS) {
    const tl = list.filter((d) => d.tier === t);
    const by = Object.groupBy(tl, (d) => d.group);
    console.log(`  ${c} ${t} ${tl.length}: ${GROUPS.filter((g) => by[g]).map((g) => `${g} ${by[g].length}`).join(" · ")}`);
  }
}
