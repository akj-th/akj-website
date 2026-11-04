// 실제 프로젝트 데이터(private/data.json, git 제외)를 접속 코드로 잠가 src/data/sealed.json 에 쓴다.
// 저장소에는 암호문만 올라간다. 접속 코드는 private/access-code.txt (git 제외) — 없으면 새로 만든다.
// 실행: npm run seal            (지금 코드로 다시 잠금)
//       npm run seal -- --new   (코드를 새로 만들기 — 기억해 둔 브라우저는 다시 입력해야 한다)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("private");
const src = path.join(dir, "data.json");
const codeFile = path.join(dir, "access-code.txt");
const out = path.resolve("src/data/sealed.json");
const ITER = 600_000;
// 헷갈리는 0·O·1·I 는 뺀다
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// 브라우저 쪽(src/lib/private.ts)과 같은 규칙 — 대소문자·공백·하이픈 무시
const normalize = (s) => s.trim().toUpperCase().replace(/[\s-]/g, "");

if (!fs.existsSync(src)) throw new Error(`평문이 없습니다: ${src}`);
let code = fs.existsSync(codeFile) && !process.argv.includes("--new") ? fs.readFileSync(codeFile, "utf8").trim() : "";
if (!code) {
  const raw = Array.from({ length: 8 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");
  code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  fs.writeFileSync(codeFile, `${code}\n`);
  console.log(`새 접속 코드: ${code}  (private/access-code.txt)`);
}

const data = JSON.parse(fs.readFileSync(src, "utf8"));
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
console.log(`잠금 → ${path.relative(process.cwd(), out)} (프로젝트 ${sealed.codes.join(", ")})`);
