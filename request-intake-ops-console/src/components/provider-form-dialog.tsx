"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { PROVIDER_LANGUAGES, SERVICE_TYPES } from "@/lib/constants";
import { splitCityArea } from "@/lib/utils";
import {
  providerFormSchema,
  type ProviderFormInput,
} from "@/lib/validation/schemas";
import type { ProviderRow } from "@/types/database";

interface ProviderFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  provider: ProviderRow | null;
  onSaved: () => void;
}

export function ProviderFormDialog({
  open,
  onOpenChange,
  provider,
  onSaved,
}: ProviderFormDialogProps) {
  const isEditing = Boolean(provider);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ProviderFormInput>({
    resolver: zodResolver(providerFormSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      phone: "",
      serviceType: "Plumbing",
      city: "",
      area: "",
      language: "Both",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (provider) {
      const { city, area } = splitCityArea(provider.city_area);
      reset({
        name: provider.name,
        phone: provider.phone,
        serviceType: provider.service_type,
        city,
        area,
        language: provider.language,
      });
    } else {
      reset({
        name: "",
        phone: "",
        serviceType: "Plumbing",
        city: "",
        area: "",
        language: "Both",
      });
    }
  }, [open, provider, reset]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setServerError(null);
    }
    onOpenChange(nextOpen);
  }

  async function onSubmit(values: ProviderFormInput) {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);

    const endpoint = isEditing
      ? `/api/providers/${provider!.id}`
      : "/api/providers";
    const method = isEditing ? "PATCH" : "POST";

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          phone: values.phone,
          serviceType: values.serviceType,
          city: values.city,
          area: values.area ?? "",
          language: values.language,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        fieldErrors?: Record<string, string>;
      } | null;

      if (!response.ok) {
        if (payload?.fieldErrors) {
          for (const [field, message] of Object.entries(payload.fieldErrors)) {
            if (
              field === "name" ||
              field === "phone" ||
              field === "serviceType" ||
              field === "city" ||
              field === "area" ||
              field === "language"
            ) {
              setError(field, { type: "server", message });
            }
          }
        }
        setServerError(
          payload?.error ??
            `Unable to ${isEditing ? "update" : "create"} provider.`
        );
        return;
      }

      toast.success(
        isEditing
          ? "Provider updated successfully"
          : "Provider added successfully"
      );
      onOpenChange(false);
      onSaved();
    } catch {
      setServerError("Network error while saving provider. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Provider" : "Add Provider"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update service provider details. Historical request assignments remain intact."
              : "Register a new service provider for request matching."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
          {serverError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="provider-name" required>
                Full name
              </Label>
              <Input
                id="provider-name"
                placeholder="e.g. Rajesh Sharma"
                disabled={submitting}
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="provider-phone" required>
                Phone number
              </Label>
              <Input
                id="provider-phone"
                type="tel"
                placeholder="e.g. +91 98101 22301"
                disabled={submitting}
                aria-invalid={Boolean(errors.phone)}
                {...register("phone")}
              />
              {errors.phone ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.phone.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="provider-service" required>
                Service type
              </Label>
              <NativeSelect
                id="provider-service"
                disabled={submitting}
                aria-invalid={Boolean(errors.serviceType)}
                {...register("serviceType")}
              >
                {SERVICE_TYPES.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </NativeSelect>
              {errors.serviceType ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.serviceType.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="provider-city" required>
                City
              </Label>
              <Input
                id="provider-city"
                placeholder="e.g. Bengaluru"
                disabled={submitting}
                aria-invalid={Boolean(errors.city)}
                {...register("city")}
              />
              {errors.city ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.city.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="provider-area">Area (optional)</Label>
              <Input
                id="provider-area"
                placeholder="e.g. Indiranagar"
                disabled={submitting}
                aria-invalid={Boolean(errors.area)}
                {...register("area")}
              />
              {errors.area ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.area.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="provider-language" required>
                Language
              </Label>
              <NativeSelect
                id="provider-language"
                disabled={submitting}
                aria-invalid={Boolean(errors.language)}
                {...register("language")}
              >
                {PROVIDER_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </NativeSelect>
              {errors.language ? (
                <p className="text-xs font-medium text-red-600">
                  {errors.language.message}
                </p>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {isEditing ? "Save changes" : "Create provider"}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
