import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in · SEO Analyzer" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const linkError =
    error === "link_invalid"
      ? "That link is invalid or has expired. Please try again."
      : undefined;
  return <LoginForm next={next} linkError={linkError} />;
}
