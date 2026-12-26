import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function nextIdentifier(prefix: string, count: number) {
  return `${prefix}-${String(count + 1).padStart(3, "0")}`;
}
