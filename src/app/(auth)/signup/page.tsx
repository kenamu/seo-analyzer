import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Sign up · SEO Analyzer" };

export default function SignupPage() {
  return <SignupForm />;
}
