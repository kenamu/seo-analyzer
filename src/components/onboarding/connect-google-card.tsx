import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getGoogleConnectErrorMessage } from "@/lib/google/error-messages";
import { cn } from "@/lib/utils";

export function ConnectGoogleCard({ error }: { error?: string }) {
  const errorMessage = getGoogleConnectErrorMessage(error);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect Google Search Console</CardTitle>
        <CardDescription>
          Grant read-only access to Search Console so we can show how your site performs in
          Google search. We only request read access — we can&apos;t modify your site or its
          Search Console settings.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}
        <a href="/api/google/authorize" className={cn(buttonVariants(), "w-full")}>
          Connect Google account
        </a>
      </CardContent>
    </Card>
  );
}
