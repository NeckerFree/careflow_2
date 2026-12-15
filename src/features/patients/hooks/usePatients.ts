
import { useQuery } from "@tanstack/react-query";
import { getPatients } from "../api/patientsApi";
import type { PatientFilters } from "../types/patientFilters";
import { patientKeys } from "../utils/patientKeys";
import { filterPatientPage } from "../utils/filterPatientPage";

const defaultFilters: PatientFilters = {
    search: "",
    status: "all",
    sort: "name",
    order: "asc",
    page: 1,
};

export function usePatients(filters: PatientFilters = defaultFilters) {
    return useQuery({
        queryKey: patientKeys.list(filters as PatientFilters),
        queryFn: ({ signal }) => getPatients({ signal }),
        select: (patients) => filterPatientPage(patients, filters),
        staleTime: 1000 * 30,
        gcTime: 5 * 60 * 1000,
    });
};