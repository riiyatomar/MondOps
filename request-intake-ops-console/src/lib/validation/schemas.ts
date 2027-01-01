import { z } from "zod";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PROVIDER_LANGUAGES,
  REQUEST_LANGUAGES,
  REQUEST_STATUSES,
  SERVICE_TYPES,
} from "@/lib/constants";

const PHONE_REGEX = /^[+]?[0-9\s()-]{7,20}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const createRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be under 120 characters."),
  phone: z
    .string()
    .trim()
    .regex(PHONE_REGEX, "Enter a valid phone number (7–20 digits/symbols).")
    .refine(
      (val) => val.replace(/\D/g, "").length >= 7 && val.replace(/\D/g, "").length <= 15,
      "Phone number must contain between 7 and 15 digits."
    ),
  serviceType: z.enum(SERVICE_TYPES, {
    message: "Please select a valid service type.",
  }),
  cityArea: z
    .string()
    .trim()
    .min(2, "City / Area must be at least 2 characters.")
    .max(120, "City / Area must be under 120 characters."),
  preferredDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, "Please select a valid preferred date."),
  language: z.enum(REQUEST_LANGUAGES, {
    message: "Please choose English or Hindi.",
  }),
  notes: z
    .string()
    .trim()
    .max(1000, "Notes must be 1,000 characters or fewer.")
    .optional()
    .or(z.literal("")),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;

/**
 * Server-side schema that explicitly validates today-or-future preferred dates
 * while still rejecting unknown fields or invalid formats.
 */
export const createRequestServerSchema = createRequestSchema
  .extend({
    preferredDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, "Please select a valid preferred date.")
      .refine((value) => {
        const todayUtc = new Date();
        todayUtc.setUTCHours(0, 0, 0, 0);
        const [year, month, day] = value.split("-").map(Number);
        const chosen = new Date(Date.UTC(year, month - 1, day));
        // Allow 1-day tolerance for client timezones west of UTC
        const minAllowed = new Date(todayUtc.getTime() - 24 * 60 * 60 * 1000);
        return chosen >= minAllowed;
      }, "Preferred date cannot be in the past."),
  })
  .strict();

export const loginSchema = z.object({
  email: z.string().trim().min(3, "Email is required.").max(254).email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters.").max(200),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const updateStatusSchema = z
  .object({
    status: z.enum(REQUEST_STATUSES, {
      message: "Invalid status value.",
    }),
  })
  .strict();

export const assignProviderSchema = z
  .object({
    providerId: z.string().uuid("Please select a valid provider."),
  })
  .strict();

export const listRequestsQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(""),
  status: z
    .union([z.enum(REQUEST_STATUSES), z.literal("all"), z.literal("")])
    .optional()
    .default("all"),
  serviceType: z
    .union([z.enum(SERVICE_TYPES), z.literal("all"), z.literal("")])
    .optional()
    .default("all"),
  cityArea: z.string().trim().max(120).optional().default(""),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .optional()
    .default(DEFAULT_PAGE_SIZE),
});

export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;

export const providerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be under 120 characters."),
  phone: z
    .string()
    .trim()
    .regex(PHONE_REGEX, "Enter a valid phone number (7–20 digits/symbols).")
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "").length;
        return digits >= 7 && digits <= 15;
      },
      "Phone number must contain between 7 and 15 digits."
    ),
  serviceType: z.enum(SERVICE_TYPES, {
    message: "Please select a valid service type.",
  }),
  city: z
    .string()
    .trim()
    .min(2, "City must be at least 2 characters.")
    .max(80, "City must be under 80 characters."),
  area: z
    .string()
    .trim()
    .max(80, "Area must be under 80 characters.")
    .optional()
    .or(z.literal("")),
  language: z.enum(PROVIDER_LANGUAGES, {
    message: "Please choose English, Hindi, or Both.",
  }),
});

export type ProviderFormInput = z.infer<typeof providerFormSchema>;

export const providerServerSchema = providerFormSchema
  .extend({
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => {
      const combined = data.area?.trim()
        ? `${data.area.trim()}, ${data.city.trim()}`
        : data.city.trim();
      return combined.length >= 2 && combined.length <= 120;
    },
    {
      message: "Combined area and city must be 120 characters or fewer.",
      path: ["area"],
    }
  );

export const providerUpdateServerSchema = providerFormSchema
  .strict()
  .refine(
    (data) => {
      const combined = data.area?.trim()
        ? `${data.area.trim()}, ${data.city.trim()}`
        : data.city.trim();
      return combined.length >= 2 && combined.length <= 120;
    },
    {
      message: "Combined area and city must be 120 characters or fewer.",
      path: ["area"],
    }
  );

export const providerStatusSchema = z
  .object({
    isActive: z.boolean({
      message: "Active status must be a boolean.",
    }),
  })
  .strict();

export const listProvidersQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(""),
  serviceType: z
    .union([z.enum(SERVICE_TYPES), z.literal("all"), z.literal("")])
    .optional()
    .default("all"),
  status: z
    .enum(["all", "active", "inactive"])
    .optional()
    .default("all"),
  activeOnly: z.enum(["true", "false"]).optional(),
});

export type ListProvidersQuery = z.infer<typeof listProvidersQuerySchema>;
