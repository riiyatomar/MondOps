import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateString: string): string {
  if (!dateString) return "—";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ? new Date(`${dateString}T00:00:00`)
    : new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function formatDateTime(dateString: string): string {
  if (!dateString) return "—";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function sanitizePostgrestFilterTerm(input: string): string {
  return input
    .replace(/[,()*%\\.:'"{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * Splits existing `providers.city_area` (e.g. "Indiranagar, Bengaluru") into
 * separate Area and City labels without changing the underlying DB column.
 */
export function splitCityArea(cityArea: string): { city: string; area: string } {
  const cleaned = cityArea.trim();
  if (!cleaned) return { city: "", area: "" };
  const idx = cleaned.lastIndexOf(",");
  if (idx === -1) {
    return { city: cleaned, area: "" };
  }
  const area = cleaned.slice(0, idx).trim();
  const city = cleaned.slice(idx + 1).trim();
  if (!city) {
    return { city: area, area: "" };
  }
  return { city, area };
}

export function composeCityArea(city: string, area?: string): string {
  const cleanCity = city.trim();
  const cleanArea = (area ?? "").trim();
  return cleanArea ? `${cleanArea}, ${cleanCity}` : cleanCity;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}
