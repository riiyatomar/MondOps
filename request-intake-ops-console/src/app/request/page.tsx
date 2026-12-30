import Link from "next/link";
import { Clock, ShieldCheck } from "lucide-react";
import { PublicRequestForm } from "@/components/public-request-form";

export const metadata = {
  title: "Submit Service Request",
  description:
    "Request reliable home and office services from Mondovia Private Limited.",
};

export default function PublicRequestPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              M
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 leading-none">
                MondOps
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Mondovia Service Request Intake
              </p>
            </div>
          </Link>
          <Link
            href="/login"
            className="text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
          >
            Staff Console &rarr;
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Book a Service Request
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed sm:text-base">
            Tell us what you need and when you prefer a visit. No login is
            required—you will receive a unique Request ID immediately after
            submitting.
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              Takes under 60 seconds
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              English &amp; Hindi support
            </span>
          </div>
        </div>

        <PublicRequestForm />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>&copy; {new Date().getFullYear()} Mondovia Private Limited</span>
          <span>Need assistance? Keep your Request ID handy when we call.</span>
        </div>
      </footer>
    </div>
  );
}
