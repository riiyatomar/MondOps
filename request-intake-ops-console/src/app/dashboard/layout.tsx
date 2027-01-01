import { OpsShell } from "@/components/ops-shell";
import {
  ForbiddenStaffNotice,
  SupabaseSetupNotice,
} from "@/components/state-views";
import { requireStaffForPage } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireStaffForPage();

  if (auth.status === "unconfigured") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <SupabaseSetupNotice />
      </div>
    );
  }

  if (auth.status === "forbidden") {
    return <ForbiddenStaffNotice email={auth.userEmail} />;
  }

  return (
    <OpsShell
      staffName={auth.staff.full_name}
      staffEmail={auth.staff.email}
      staffRole={auth.staff.role}
    >
      {children}
    </OpsShell>
  );
}
