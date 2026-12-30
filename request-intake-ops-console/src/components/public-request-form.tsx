"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { REQUEST_LANGUAGES, SERVICE_TYPES } from "@/lib/constants";
import { getTodayIsoDate } from "@/lib/utils";
import {
  createRequestSchema,
  type CreateRequestInput,
} from "@/lib/validation/schemas";

interface SubmissionSuccess {
  id: string;
  requestNumber: string;
  createdAt: string;
}

export function PublicRequestForm() {
  const inFlightRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<SubmissionSuccess | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const minDate = getTodayIsoDate();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreateRequestInput>({
    resolver: zodResolver(createRequestSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      phone: "",
      serviceType: undefined,
      cityArea: "",
      preferredDate: "",
      language: "English",
      notes: "",
    },
  });

  async function submitValidatedValues(values: CreateRequestInput) {
    setSubmitting(true);
    setFailure(null);

    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          phone: values.phone,
          serviceType: values.serviceType,
          cityArea: values.cityArea,
          preferredDate: values.preferredDate,
          language: values.language,
          notes: values.notes ?? "",
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        id?: string;
        requestNumber?: string;
        createdAt?: string;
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
              field === "cityArea" ||
              field === "preferredDate" ||
              field === "language" ||
              field === "notes"
            ) {
              setError(field, { type: "server", message });
            }
          }
          setFailure(
            payload.error ?? "Please check the form fields and try again."
          );
          return;
        }

        setFailure(
          payload?.error ??
            "We could not save your service request right now. Please try again shortly."
        );
        return;
      }

      if (!payload?.requestNumber || !payload?.id) {
        setFailure(
          "Your request could not be confirmed. Please try submitting again."
        );
        return;
      }

      setSuccess({
        id: payload.id,
        requestNumber: payload.requestNumber,
        createdAt: payload.createdAt ?? new Date().toISOString(),
      });
      toast.success("Service request submitted");
      reset();
    } catch {
      setFailure(
        "Unable to reach the server. Please check your internet connection and try again."
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current || submitting) return;
    inFlightRef.current = true;
    void handleSubmit(
      async (values) => {
        await submitValidatedValues(values);
      },
      () => {
        inFlightRef.current = false;
      }
    )(event);
  }

  async function handleCopyId() {
    if (!success) return;
    try {
      await navigator.clipboard.writeText(success.requestNumber);
      setCopied(true);
      toast.success("Request ID copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy Request ID");
    }
  }

  if (success) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs sm:p-10">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/60">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          Your service request has been submitted successfully.
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 leading-relaxed">
          Our operations team has received your details and will contact you on
          your phone number shortly to confirm availability.
        </p>

        <div className="mx-auto mt-6 max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
          <p className="text-xs font-medium tracking-wider text-slate-500 uppercase">
            Generated Request ID
          </p>
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <span className="font-mono text-lg font-semibold tracking-tight text-slate-900">
              {success.requestNumber}
            </span>
            <button
              type="button"
              onClick={handleCopyId}
              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
              aria-label="Copy request ID"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
          {copied ? (
            <p className="mt-1 text-xs font-medium text-emerald-700">
              Copied to clipboard
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Save this reference ID for follow-up inquiries.
            </p>
          )}
        </div>

        <div className="mt-7 flex justify-center">
          <Button
            variant="secondary"
            onClick={() => {
              setSuccess(null);
              setFailure(null);
              setCopied(false);
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Submit another request
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="mb-6 border-b border-slate-100 pb-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Request Details
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Fields marked with <span className="text-red-500">*</span> are required.
        </p>
      </div>

      {failure ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="flex-1">
            <p className="font-semibold">Unable to submit request</p>
            <p className="mt-0.5 text-red-700">{failure}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name" required>
            Full name
          </Label>
          <Input
            id="name"
            placeholder="e.g. Aarav Mehta"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            disabled={submitting}
            {...register("name")}
          />
          {errors.name ? (
            <p className="text-xs font-medium text-red-600">{errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phone" required>
            Phone number
          </Label>
          <Input
            id="phone"
            type="tel"
            placeholder="e.g. +91 98450 11001"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            disabled={submitting}
            {...register("phone")}
          />
          {errors.phone ? (
            <p className="text-xs font-medium text-red-600">{errors.phone.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="serviceType" required>
            Service type
          </Label>
          <NativeSelect
            id="serviceType"
            defaultValue=""
            aria-invalid={Boolean(errors.serviceType)}
            disabled={submitting}
            {...register("serviceType")}
          >
            <option value="" disabled>
              Select a service...
            </option>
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
          <Label htmlFor="cityArea" required>
            City / Area
          </Label>
          <Input
            id="cityArea"
            placeholder="e.g. Indiranagar, Bengaluru"
            aria-invalid={Boolean(errors.cityArea)}
            disabled={submitting}
            {...register("cityArea")}
          />
          {errors.cityArea ? (
            <p className="text-xs font-medium text-red-600">
              {errors.cityArea.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="preferredDate" required>
            Preferred date
          </Label>
          <Input
            id="preferredDate"
            type="date"
            min={minDate}
            aria-invalid={Boolean(errors.preferredDate)}
            disabled={submitting}
            {...register("preferredDate")}
          />
          {errors.preferredDate ? (
            <p className="text-xs font-medium text-red-600">
              {errors.preferredDate.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="language" required>
            Preferred language
          </Label>
          <NativeSelect
            id="language"
            aria-invalid={Boolean(errors.language)}
            disabled={submitting}
            {...register("language")}
          >
            {REQUEST_LANGUAGES.map((lang) => (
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

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="notes">Additional notes (optional)</Label>
          <Textarea
            id="notes"
            placeholder="Describe the issue, landmark, or convenient time window..."
            aria-invalid={Boolean(errors.notes)}
            disabled={submitting}
            {...register("notes")}
          />
          {errors.notes ? (
            <p className="text-xs font-medium text-red-600">{errors.notes.message}</p>
          ) : (
            <p className="text-xs text-slate-400">Up to 1,000 characters.</p>
          )}
        </div>
      </div>

      <div className="mt-7 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Your information is used solely to coordinate this service request.
        </p>
        <Button type="submit" size="lg" disabled={submitting} className="sm:min-w-[200px]">
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Submit Request
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
