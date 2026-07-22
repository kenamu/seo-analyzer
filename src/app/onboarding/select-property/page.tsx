import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listUserProperties } from "@/lib/google/properties-repo";
import { getCsrfToken } from "@/lib/security/csrf";
import { PropertySelectionList } from "@/components/onboarding/property-selection-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Select a property · SEO Analyzer" };

export default async function SelectPropertyPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: properties } = await listUserProperties(supabase, userId);
  const csrfToken = await getCsrfToken();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Select a property</CardTitle>
        <CardDescription>
          Choose the Search Console property you want to analyze. You can change this later.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PropertySelectionList properties={properties ?? []} csrfToken={csrfToken} />
      </CardContent>
    </Card>
  );
}
