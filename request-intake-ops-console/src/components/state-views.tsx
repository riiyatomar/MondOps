import Link from "next/link";
import { AlertTriangle, Inbox, Settings2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-14 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/80 p-4 text-red-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-sm text-red-700">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function SupabaseSetupNotice() {
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950 shadow-xs">
      <div className="flex items-start gap-3">
        <Settings2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="space-y-2 text-sm">
          <h2 className="text-base font-semibold">Supabase Configuration Required</h2>
          <p className="text-amber-900/90 leading-relaxed">
            Connect this application to a Supabase project to enable database
            persistence and staff authentication. Add the following keys to{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              .env.local
            </code>
            :
          </p>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key`}
          </pre>
          <p className="text-xs text-amber-800">
            Then run the SQL migrations in{" "}
            <code className="font-mono">supabase/migrations/</code> and{" "}
            <code className="font-mono">supabase/seed.sql</code>. See{" "}
            <code className="font-mono">README.md</code> for complete setup steps.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForbiddenStaffNotice({ email }: { email: string | null }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4">
      <div className="w-full rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">
          Staff access not provisioned
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          {email ? (
            <>
              The account <strong className="font-medium text-slate-900">{email}</strong>{" "}
              is signed in, but it is not registered as an active operations staff member.
            </>
          ) : (
            "Your account is not registered as an active operations staff member."
          )}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Ask an administrator to add your Auth user ID to{" "}
          <code className="font-mono">public.staff_members</code>.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild variant="secondary">
            <Link href="/request">Public Request Form</Link>
          </Button>
          <SignOutRedirectButton />
        </div>
      </div>
    </div>
  );
}

import { SignOutRedirectButton } from "@/components/sign-out-button";
