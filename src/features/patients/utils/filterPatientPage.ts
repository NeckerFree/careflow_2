import type { Patient } from "../types/patient";
import type { PatientFilters } from "../types/patientFilters";

export function filterPatientPage(patients: Patient[], filters: PatientFilters) {
  const search = filters.search.trim().toLocaleLowerCase();
  const matchingPatients = patients.filter((patient) => {
    const searchable = [
      patient.name,
      patient.id,
      patient.identification,
      patient.identificationNumber,
    ].join(" ").toLocaleLowerCase();
    return searchable.includes(search) &&
      (filters.status === "all" || patient.status === filters.status);
  });

  if (filters.sort === "name") {
    matchingPatients.sort((first, second) => {
      const comparison = `${first.name}`.localeCompare(
        `${second.name}`
      );
      return filters.order === "asc" ? comparison : -comparison;
    });
  } else if (filters.sort === "createdAt") {
    matchingPatients.sort((first, second) => {
      const firstDate = Date.parse(
        first.createdAt ?? first.registrationDate ?? first.registeredAt ?? ""
      );
      const secondDate = Date.parse(
        second.createdAt ?? second.registrationDate ?? second.registeredAt ?? ""
      );
      const firstValue = Number.isNaN(firstDate) ? 0 : firstDate;
      const secondValue = Number.isNaN(secondDate) ? 0 : secondDate;
      const comparison = firstValue - secondValue;
      return filters.order === "asc" ? comparison : -comparison;
    });
  }

  const pageSize = 10;
  const totalPages = Math.ceil(matchingPatients.length / pageSize);
  const offset = (filters.page - 1) * pageSize;
  return {
    items: matchingPatients.slice(offset, offset + pageSize),
    totalPages,
  };
}

