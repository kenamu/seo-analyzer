import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getConnectionSummary } from "@/lib/google/connection-repo";
import { listUserProperties } from "@/lib/google/properties-repo";
import { getCsrfToken } from "@/lib/security/csrf";
import { IntegrationsPanel } from "@/components/dashboard/integrations-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Dashboard · SEO Analyzer" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", userId)
    .single();

  if (!profile?.onboarding_completed) redirect("/onboarding/connect-google");

  const [connection, propertiesResult, csrfToken] = await Promise.all([
    getConnectionSummary(userId),
    listUserProperties(supabase, userId),
    getCsrfToken(),
  ]);
  const selectedProperty = propertiesResult.data?.find((property) => property.is_selected);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Your connected Search Console property.</p>
      </div>

      <IntegrationsPanel
        connection={connection}
        selectedProperty={selectedProperty}
        csrfToken={csrfToken}
      />

      <Card>
        <CardHeader>
          <CardTitle>Performance analysis</CardTitle>
          <CardDescription>Coming in Phase 2.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Once available, you&apos;ll see clicks, impressions, and ranking trends for{" "}
            {selectedProperty?.site_url ?? "your property"} here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
