import { ProvidersManagementClient } from "@/components/providers-management-client";
import { ErrorBanner } from "@/components/state-views";
import { requireStaffForPage } from "@/lib/supabase/auth";
import type { ProviderRow } from "@/types/database";

export const metadata = {
  title: "Provider Management",
};

export default async function ProvidersPage() {
  const auth = await requireStaffForPage();
  if (auth.status !== "authorized") {
    return null;
  }

  let providers: ProviderRow[] = [];
  let loadError: string | null = null;

  const { data, error } = await auth.supabase
    .from("providers")
    .select(
      "id, name, phone, service_type, city_area, language, is_active, created_at"
    )
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    console.error("Failed to load providers page:", error.message);
    loadError = "Unable to load service providers from Supabase.";
  } else {
    providers = (data ?? []) as ProviderRow[];
  }

  const active = providers.filter((p) => p.is_active).length;
  const counts = {
    total: providers.length,
    active,
    inactive: providers.length - active,
  };

  if (loadError) {
    return <ErrorBanner message={loadError} />;
  }

  return (
    <ProvidersManagementClient
      initialProviders={providers}
      initialCounts={counts}
      role={auth.staff.role}
    />
  );
}
