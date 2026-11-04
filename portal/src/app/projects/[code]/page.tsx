import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PrivateProject from "@/components/views/PrivateProject";
import ProjectDetail from "@/components/views/ProjectDetail";
import { PROJECTS, project } from "@/data/projects";
import sealed from "@/data/sealed.json";

export const dynamicParams = false;

// 실제 프로젝트는 코드 번호만 평문이고 내용은 암호문 — 페이지 틀만 미리 만들고 브라우저에서 푼다
export function generateStaticParams() {
  return [...PROJECTS.map((p) => ({ code: p.code })), ...sealed.codes.map((code) => ({ code }))];
}

export async function generateMetadata({ params }: PageProps<"/projects/[code]">): Promise<Metadata> {
  const { code } = await params;
  const p = project(code);
  return { title: p ? `${p.code} ${p.name}` : code };
}

export default async function Page({ params }: PageProps<"/projects/[code]">) {
  const { code } = await params;
  const p = project(code);
  if (p) return <ProjectDetail p={p} />;
  if (sealed.codes.includes(code)) return <PrivateProject code={code} />;
  notFound();
}
