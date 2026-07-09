import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SessionControl } from "@/components/session/SessionControl";

export default async function SessionPage({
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
    redirect(`/login?next=/session/${code}`);
  }

  const { data: session } = await supabase
    .from("sessions")
    .select("id, join_code, status, decision_id")
    .eq("join_code", code.toUpperCase())
    .maybeSingle();

  if (!session) {
    notFound();
  }

  const { data: decision } = await supabase
    .from("decisions")
    .select("impact_statement")
    .eq("id", session.decision_id)
    .maybeSingle();

  return (
    <SessionControl
      sessionId={session.id}
      joinCode={session.join_code}
      initialStatus={session.status}
      impactStatement={decision?.impact_statement ?? ""}
    />
  );
}
