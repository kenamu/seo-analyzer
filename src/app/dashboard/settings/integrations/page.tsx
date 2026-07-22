import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getConnectionSummary } from "@/lib/google/connection-repo";
import { listUserProperties } from "@/lib/google/properties-repo";
import { getCsrfToken } from "@/lib/security/csrf";
import { IntegrationsPanel } from "@/components/dashboard/integrations-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getGoogleConnectErrorMessage } from "@/lib/google/error-messages";

export const metadata: Metadata = { title: "Integrations · SEO Analyzer" };

export default async function IntegrationsSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { error } = await searchParams;
  const errorMessage = getGoogleConnectErrorMessage(error);

  const [connection, propertiesResult, csrfToken] = await Promise.all([
    getConnectionSummary(userId),
    listUserProperties(supabase, userId),
    getCsrfToken(),
  ]);
  const selectedProperty = propertiesResult.data?.find((property) => property.is_selected);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground">Manage your Google Search Console connection.</p>
      </div>

      {errorMessage && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <IntegrationsPanel
        connection={connection}
        selectedProperty={selectedProperty}
        csrfToken={csrfToken}
      />
    </div>
  );
}
