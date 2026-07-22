import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { DisconnectGoogleButton } from "@/components/dashboard/disconnect-google-button";
import type { ConnectionSummary } from "@/lib/google/connection-repo";
import type { SearchConsolePropertyDTO } from "@/types/google";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive"> = {
  connected: "default",
  error: "destructive",
  revoked: "secondary",
};

function formatDate(value: string | null) {
  if (!value) return "Never";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function IntegrationsPanel({
  connection,
  selectedProperty,
  csrfToken,
}: {
  connection: ConnectionSummary | null;
  selectedProperty: SearchConsolePropertyDTO | undefined;
  csrfToken: string;
}) {
  if (!connection) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Google Search Console</CardTitle>
          <CardDescription>No Google account connected yet.</CardDescription>
        </CardHeader>
        <CardContent>
          <a href="/api/google/authorize" className={buttonVariants()}>
            Connect Google account
          </a>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Google Search Console</CardTitle>
        <CardDescription>Read-only access to your Search Console data.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Google account</dt>
            <dd className="font-medium">{connection.google_account_email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Connection status</dt>
            <dd>
              <Badge variant={STATUS_VARIANT[connection.connection_status] ?? "secondary"}>
                {connection.connection_status}
              </Badge>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Property</dt>
            <dd className="font-medium">{selectedProperty?.site_url ?? "None selected"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Property type</dt>
            <dd>
              {selectedProperty ? (
                <Badge variant={selectedProperty.property_type === "domain" ? "default" : "secondary"}>
                  {selectedProperty.property_type === "domain" ? "Domain" : "URL prefix"}
                </Badge>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Permission level</dt>
            <dd className="font-medium">{selectedProperty?.permission_level ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last verified</dt>
            <dd className="font-medium">{formatDate(connection.last_verified_at)}</dd>
          </div>
        </dl>

        {connection.connection_status === "error" && connection.last_error && (
          <p className="text-sm text-destructive">
            There was a problem with this connection. Try reconnecting your Google account.
          </p>
        )}

        <Separator />

        <div className="flex flex-wrap gap-2">
          <Link
            href="/onboarding/select-property"
            className={buttonVariants({ variant: "secondary" })}
          >
            Change property
          </Link>
          <DisconnectGoogleButton csrfToken={csrfToken} />
        </div>
      </CardContent>
    </Card>
  );
}
