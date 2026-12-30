import Link from "next/link";
import { ArrowRight, ClipboardList, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              S
            </div>
            <div>
              <span className="text-sm font-semibold text-slate-900">
                SERVOPS
              </span>
              <span className="ml-2 hidden text-xs text-slate-500 sm:inline">
                Mondovia Private Limited
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Staff Login</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/request">New Request</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
            SERVOPS &middot; Mondovia Private Limited
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Service Operations &amp; Request Management
          </h1>
          <p className="mt-4 text-base text-slate-600 leading-relaxed sm:text-lg">
            Customers can submit local service requests in seconds without
            creating an account. Authorized operations staff manage intake,
            assign verified providers, and track every status change in a
            secured workflow.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  Customer Request Portal
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Submit plumbing, electrical, AC repair, cleaning, carpentry,
                  or appliance requests with instant reference IDs.
                </p>
              </div>
              <Button asChild className="mt-5 w-full justify-between">
                <Link href="/request">
                  <span>Open request form</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div>
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  Staff Operations Console
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  Protected by Supabase Auth, strict PostgreSQL Row-Level
                  Security, forward-only status rules, and full audit history.
                </p>
              </div>
              <Button
                asChild
                variant="secondary"
                className="mt-5 w-full justify-between"
              >
                <Link href="/login">
                  <span>Staff sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
