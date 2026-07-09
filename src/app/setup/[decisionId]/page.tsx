import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SetupEditor } from "@/components/setup/SetupEditor";

export default async function SetupPage({
  params,
}: {
  params: Promise<{ decisionId: string }>;
}) {
  const { decisionId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/setup/${decisionId}`);
  }

  const [{ data: decision, error: decisionError }, { data: criteria }, { data: options }] =
    await Promise.all([
      supabase.from("decisions").select("*").eq("id", decisionId).single(),
      supabase
        .from("criteria")
        .select("*")
        .eq("decision_id", decisionId)
        .order("position"),
      supabase
        .from("options")
        .select("*")
        .eq("decision_id", decisionId)
        .order("position"),
    ]);

  if (decisionError || !decision) {
    notFound();
  }

  return (
    <SetupEditor
      decision={decision}
      initialCriteria={criteria ?? []}
      initialOptions={options ?? []}
    />
  );
}
