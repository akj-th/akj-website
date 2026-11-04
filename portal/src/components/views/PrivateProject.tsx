"use client";

import { usePrivateProjects } from "@/lib/private";
import { Card, Empty } from "@/components/ui";
import ProjectDetail from "./ProjectDetail";

/** 접속 코드로 푼 실제 프로젝트 페이지 */
export default function PrivateProject({ code }: { code: string }) {
  const p = usePrivateProjects().find((x) => x.code === code);
  if (!p)
    return (
      <Card>
        <Empty>프로젝트를 열 수 없습니다 — 데이터가 다시 잠겼다면 잠그기 후 새 코드로 들어오세요</Empty>
      </Card>
    );
  return <ProjectDetail p={p} />;
}
