import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResultsView } from "@/components/results/ResultsView";

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/results/${code}`);
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("id, status, decision_id")
    .eq("join_code", code.toUpperCase())
    .maybeSingle();

  if (!session) {
    notFound();
  }

  if (session.status !== "revealed") {
    return (
      <main className="flex-1 flex items-center justify-center p-6">
        <p className="text-sm text-muted">
          Results haven&apos;t been revealed yet.
        </p>
      </main>
    );
  }

  const { data: decision } = await supabase
    .from("decisions")
    .select("impact_statement, default_split, floors_on, sustainability_floor")
    .eq("id", session.decision_id)
    .maybeSingle();

  const { data: rows } = await supabase.rpc("get_decision_results", {
    p_session_id: session.id,
  });

  return (
    <ResultsView
      impactStatement={decision?.impact_statement ?? ""}
      defaultSplit={decision?.default_split ?? 50}
      floorsOnDefault={decision?.floors_on ?? false}
      sustainabilityFloor={decision?.sustainability_floor ?? 55}
      options={rows ?? []}
    />
  );
}
