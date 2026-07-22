import { z } from "zod";

const password = z
  .string()
  .min(8, "Must be at least 8 characters long.")
  .regex(/[a-zA-Z]/, "Must contain at least one letter.")
  .regex(/[0-9]/, "Must contain at least one number.");

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(1, "Please enter your name.").max(200),
    email: z.email("Please enter a valid email address.").trim(),
    password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.email("Please enter a valid email address.").trim(),
  password: z.string().min(1, "Please enter your password."),
});

export const forgotPasswordSchema = z.object({
  email: z.email("Please enter a valid email address.").trim(),
});

export const resetPasswordSchema = z
  .object({
    password,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match.",
    path: ["confirmPassword"],
  });
