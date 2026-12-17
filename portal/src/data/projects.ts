// 프로젝트 타입·유형 라벨. 데모 프로젝트를 다시 넣을 때는 코드 순번 11~19, 건축주·주소·금액은 지어낸 값만.

export const TYPE_LABEL: Record<number, string> = {
  1: "신축",
  2: "증축·대수선",
  3: "인테리어",
  4: "도시설계",
  5: "연구용역",
  6: "기획·브랜딩",
  7: "공모전",
  8: "사내스터디",
};

export const STAGES = ["기획", "계획설계", "기본설계", "실시설계", "인허가", "시공", "준공"] as const;
export type Stage = (typeof STAGES)[number];
export type ProjectStatus = "진행" | "대기" | "보류" | "완료";

export interface ModelFile {
  name: string;
  /** 뷰어로 열 수 있는 데모 파일 경로 */
  sample?: string;
}

export interface Project {
  code: string;
  name: string;
  client: string;
  address: string;
  stage: Stage;
  /** 현재 단계 안에서의 진행률 */
  progress: number;
  status: ProjectStatus;
  pm: string;
  team: string[];
  start: string;
  due: string;
  fee: number;
  billed: number;
  area?: number;
  note: string;
  models: ModelFile[];
  /** 실제 프로젝트(접속 코드로 잠근 데이터). pm·team 은 사람 id 대신 이름이고, D-day 는 실제 오늘 기준 */
  real?: boolean;
}

// 데모 프로젝트는 비웠다 — 프로젝트 목록은 실제 프로젝트(sealed.json)만 보인다
export const PROJECTS: Project[] = [];

export const project = (code: string) => PROJECTS.find((p) => p.code === code);
export const typeOf = (code: string) => TYPE_LABEL[Number(code[0])] ?? "기타";

/** 실제 프로젝트 폴더 템플릿(00 ADMIN ~ 04 OUTPUT) 구조에 데모 파일을 몇 개씩 넣는다 */
export interface FileNode {
  name: string;
  kind: "folder" | "pdf" | "dwg" | "3dm" | "img" | "doc" | "xls";
  size?: string;
  sample?: string;
  children?: FileNode[];
}

export function fileTree(p: Project): FileNode[] {
  const models: FileNode[] = p.models.map((m) => ({ name: m.name, kind: "3dm", size: "24.1MB", sample: m.sample }));
  const d = p.code;
  return [
    { name: "00 ADMIN", kind: "folder", children: [
      { name: "00 CONTRACT", kind: "folder", children: [{ name: `${d}_설계용역계약서.pdf`, kind: "pdf", size: "1.2MB" }] },
      { name: "01 INCOMING", kind: "folder", children: [{ name: "건축주_요구사항.pdf", kind: "pdf", size: "640KB" }] },
      { name: "02 OUTGOING", kind: "folder", children: [] },
      { name: "03 MEETING", kind: "folder", children: [{ name: "261015_회의록.docx", kind: "doc", size: "48KB" }, { name: "261024_회의록.docx", kind: "doc", size: "52KB" }] },
      { name: "04 SCHEDULE", kind: "folder", children: [{ name: "공정표.xlsx", kind: "xls", size: "88KB" }] },
    ] },
    { name: "01 DATA", kind: "folder", children: [
      { name: "01 SITE", kind: "folder", children: [{ name: "현황측량도.dwg", kind: "dwg", size: "3.4MB" }, { name: "현장사진_01.jpg", kind: "img", size: "4.1MB" }] },
      { name: "04 REFERENCE", kind: "folder", children: [] },
    ] },
    { name: "02 DESIGN", kind: "folder", children: [
      { name: "01 CAD", kind: "folder", children: [{ name: "01. 평면도 총합.dwg", kind: "dwg", size: "8.7MB" }, { name: "02. 입면도.dwg", kind: "dwg", size: "5.2MB" }] },
      { name: "02 3D", kind: "folder", children: models },
      { name: "03 GRAPHIC", kind: "folder", children: [{ name: "투시도_01.jpg", kind: "img", size: "6.8MB" }] },
    ] },
    { name: "03 REVIEW", kind: "folder", children: [
      { name: "00 법규 검토", kind: "folder", children: [{ name: "법규검토서.pdf", kind: "pdf", size: "900KB" }] },
      { name: "01 건축허가", kind: "folder", children: [] },
    ] },
    { name: "04 OUTPUT", kind: "folder", children: [{ name: "중간보고.pdf", kind: "pdf", size: "18.2MB" }] },
  ];
}
