import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function NewSetupPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/setup/new");
  }

  const { data, error } = await supabase
    .from("decisions")
    .insert({ facilitator_id: user.id })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "failed to create decision");
  }

  redirect(`/setup/${data.id}`);
}
