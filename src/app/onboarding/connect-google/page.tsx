import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ConnectGoogleCard } from "@/components/onboarding/connect-google-card";

export const metadata: Metadata = { title: "Connect Google · SEO Analyzer" };

export default async function ConnectGooglePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", userId)
    .single();

  // Already-onboarded users manage their connection from settings instead of
  // re-running the first-time connect flow.
  if (profile?.onboarding_completed) redirect("/dashboard");

  const { error } = await searchParams;
  return <ConnectGoogleCard error={error} />;
}
