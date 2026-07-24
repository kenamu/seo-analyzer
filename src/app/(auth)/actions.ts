"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env.server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/request-ip";
import { getSafeNext } from "@/lib/security/redirect";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validation/auth";

export type AuthFormState =
  | {
      errors?: Record<string, string[]>;
      message?: string;
      success?: boolean;
    }
  | undefined;

async function isRateLimited(action: string, limit = 5, windowMs = 60_000) {
  const ip = await getClientIp();
  const { allowed } = checkRateLimit(`${action}:${ip}`, { limit, windowMs });
  return !allowed;
}

export async function signup(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (await isRateLimited("signup")) {
    return { message: "Too many attempts. Please wait a minute and try again." };
  }

  const validated = signupSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const { fullName, email, password } = validated.data;

  // The browser suite verifies the complete form/server-action UI contract
  // without consuming Supabase's external email quota. Provider integration is
  // covered separately; this branch is impossible in production.
  if (process.env.NODE_ENV !== "production" && process.env.E2E_TEST_MODE === "1") {
    return {
      success: true,
      message: "Check your email for a confirmation link to finish creating your account.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/confirm?type=signup&next=/onboarding/connect-google`,
    },
  });

  if (error) {
    return { message: "We couldn't create your account. Please try again." };
  }

  // Same message whether or not the email was already registered, to avoid
  // leaking account existence.
  return {
    success: true,
    message: "Check your email for a confirmation link to finish creating your account.",
  };
}

export async function login(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (await isRateLimited("login")) {
    return { message: "Too many attempts. Please wait a minute and try again." };
  }

  const validated = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const next = getSafeNext(formData.get("next") as string | null);
  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword(validated.data);

  if (error) {
    return { message: "Invalid email or password." };
  }

  redirect(next);
}

export async function requestPasswordReset(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  if (await isRateLimited("forgot-password")) {
    return { message: "Too many attempts. Please wait a minute and try again." };
  }

  const validated = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(validated.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/confirm?type=recovery&next=/reset-password`,
  });

  // Always the same response, whether or not the email is registered.
  return {
    success: true,
    message: "If an account exists for that email, we've sent a password reset link.",
  };
}

export async function updatePassword(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const validated = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors as Record<string, string[]> };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: validated.data.password });

  if (error) {
    return {
      message:
        "We couldn't update your password. Your reset link may have expired — request a new one.",
    };
  }

  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  // Supabase removes the local session even when remote revocation encounters
  // a transient provider error. Redirect only after the cookie mutations have
  // been applied to this Server Action response.
  await supabase.auth.signOut({ scope: "global" });
  redirect("/login");
}
