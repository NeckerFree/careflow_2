// features/patients/components/PatientManagement.tsx
import { useSearchParams } from "react-router";
import { usePatients } from "../hooks/usePatients";
import { useSelectedPatientId, useSelectPatient } from "../hooks/usePatientSelection";
import type { PatientFilters } from "../types/patientFilters";
import { parsePatientFilters } from "../utils/parsePatientFilters";
import Pagination from "./Pagination";
import PatientList from "./PatientList";
import { PatientDetails } from "./PatientDetails";
import Button from "../../../shared/components/Button";

interface PatientManagementProps {
  onScheduleAppointment?: (patientId: string, patientName: string) => void;
}

export function PatientManagement({
  onScheduleAppointment,
}: PatientManagementProps = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedPatientId = useSelectedPatientId();
  const selectPatient = useSelectPatient();
  const filters = parsePatientFilters(searchParams);
  const patientsQuery = usePatients(filters);

  function updateFilter(key: keyof PatientFilters, value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      if (key !== "page") {
        next.set("page", "1");
      }
      return next;
    });
  }

  return (
    <main>
      <h1>Patients</h1>
      <label>
        Search patients
        <input
          value={filters.search}
          onChange={(event) => updateFilter("search", event.target.value)}
        />
      </label>
      <label>
        Filter by status
        <select
          value={filters.status}
          onChange={(event) => updateFilter("status", event.target.value)}
        >
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="critical">Critical</option>
        </select>
      </label>
      <label>
        Sort patients
        <select
          value={filters.sort}
          onChange={(event) => updateFilter("sort", event.target.value)}
        >
          <option value="name">Name</option>
          <option value="createdAt">Registration date</option>
        </select>
      </label>
      <label>
        Sort order
        <select
          value={filters.order}
          onChange={(event) => updateFilter("order", event.target.value)}
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>

      {patientsQuery.isPending && <p>Loading patients...</p>}
      {patientsQuery.isError && (
        <div>
          <p role="alert">Unable to load patients: {patientsQuery.error.message}</p>
          <Button variant="secondary" onClick={() => patientsQuery.refetch()}>Retry</Button>
        </div>
      )}
      {patientsQuery.data && (
        <>
          <PatientList
            patients={patientsQuery.data.items}
            selectedPatientId={selectedPatientId}
            onSelectPatient={selectPatient}
          />
          <Pagination
            currentPage={filters.page}
            totalPages={patientsQuery.data.totalPages}
            onPageChange={(page) => updateFilter("page", String(page))}
          />
        </>
      )}
      <PatientDetails
        patientId={selectedPatientId}
        onScheduleAppointment={onScheduleAppointment}
      />
    </main>
  );
}

export default PatientManagement;