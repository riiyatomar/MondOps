"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { loginSchema, type LoginInput } from "@/lib/validation/schemas";

export function LoginForm({ isConfigured }: { isConfigured: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rawNext = searchParams.get("next");
  const safeNext =
    rawNext &&
    (rawNext === "/dashboard" || rawNext.startsWith("/dashboard/")) &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("\\")
      ? rawNext
      : "/dashboard";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    if (!isConfigured || submitting) return;
    setSubmitting(true);
    setAuthError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setAuthError(
          error.message.toLowerCase().includes("invalid")
            ? "Invalid email or password. Please verify your staff credentials."
            : "Unable to sign in right now. Please try again."
        );
        return;
      }

      router.push(safeNext);
      router.refresh();
    } catch {
      setAuthError("Authentication service is unavailable right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-xs"
    >
      {authError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{authError}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="email" required>
          Work email
        </Label>
        <Input
          id="email"
          type="email"
          placeholder="staff@mondovia.in"
          autoComplete="email"
          disabled={!isConfigured || submitting}
          aria-invalid={Boolean(errors.email)}
          {...register("email")}
        />
        {errors.email ? (
          <p className="text-xs font-medium text-red-600">{errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password" required>
          Password
        </Label>
        <Input
          id="password"
          type="password"
          placeholder="Enter your password"
          autoComplete="current-password"
          disabled={!isConfigured || submitting}
          aria-invalid={Boolean(errors.password)}
          {...register("password")}
        />
        {errors.password ? (
          <p className="text-xs font-medium text-red-600">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={!isConfigured || submitting}
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Signing in...
          </>
        ) : (
          <>
            <Lock className="h-4 w-4" />
            Sign in to Console
          </>
        )}
      </Button>

      <p className="text-center text-xs text-slate-500">
        Access is restricted to provisioned Mondovia operations staff. Public
        registration is disabled.
      </p>
    </form>
  );
}
