// features/patients/utils/parsePatientFilters.ts
import type { PatientFilters } from "../types/patientFilters";

export function parsePatientFilters(searchParams: URLSearchParams): PatientFilters {
  const rawStatus = searchParams.get("status");
  const rawSort = searchParams.get("sort");
  const rawOrder = searchParams.get("order");
  const rawPage = Number(searchParams.get("page"));
  const statuses: PatientFilters["status"][] = ["all", "active", "inactive", "critical"];
  const status = statuses.find((candidate) => candidate === rawStatus) ?? "all";

  return {
    search: searchParams.get("search") ?? "",
    status,
    sort:
      rawSort === "createdAt" ||
      rawSort === "registrationDate" ||
      rawSort === "registeredAt"
        ? "createdAt"
        : "name",
    order: rawOrder === "desc" ? "desc" : "asc",
    page: Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1,
  };
}
