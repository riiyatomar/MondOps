import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { SupabaseSetupNotice } from "@/components/state-views";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata = {
  title: "Staff Login",
  description: "Sign in to the Mondovia Operations Console.",
};

export default function LoginPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-base font-bold text-white shadow-xs">
              M
            </div>
          </Link>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
            MondOps Staff Console
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Sign in with your authorized Mondovia staff account.
          </p>
        </div>

        {!configured ? <SupabaseSetupNotice /> : null}

        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          }
        >
          <LoginForm isConfigured={configured} />
        </Suspense>

        <div className="text-center">
          <Link
            href="/request"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to public request form
          </Link>
        </div>
      </div>
    </div>
  );
}
