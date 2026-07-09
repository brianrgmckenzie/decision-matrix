"use client";

import { use } from "react";
import { ScoreFlow } from "@/components/score/ScoreFlow";

export default function ScorePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  return <ScoreFlow joinCode={code} />;
}
