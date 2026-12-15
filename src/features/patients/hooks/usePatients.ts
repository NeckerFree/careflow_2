// features/patients/hooks/usePatients.ts

import { useQuery } from "@tanstack/react-query";
import { getPatients } from "../api/patientsApi";
import type { PatientFilters } from "../types/patientFilters";
import { queryKeys as patientKeys } from "../queries/queryKeys";

const defaultFilters: PatientFilters = {
    search: "",
    status: "all",
    sort: "name",
    order: "asc",
    page: 1,
};

export function usePatients(filters: PatientFilters = defaultFilters) {
    return useQuery({
        queryKey: patientKeys.list(filters),
        queryFn: ({ signal }) => getPatients(filters, { signal }),
        staleTime: 1000 * 30,
        gcTime: 5 * 60 * 1000,
    });
};