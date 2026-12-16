// features/patients/hooks/usePatientStatusMutation.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PatientVersionConflictError,
  updatePatientStatus,
} from "../api/patientsApi";
import type { PatientPage } from "../api/patientsApi";
import type { Patient, PatientStatus } from "../types/patient";
import type { PatientFilters } from "../types/patientFilters";
import { queryKeys as patientKeys } from "../queries/queryKeys";

type StatusMutationVariables = {
  patientId: number;
  status: PatientStatus;
  expectedVersion: number;
};

const patientStatusQueues = new Map<number, Promise<unknown>>();

export function usePatientStatusMutation() {
  const queryClient = useQueryClient();

  function getCachedPatient(patientId: number): Patient | undefined {
    const entries = queryClient.getQueriesData<PatientPage>({
      queryKey: patientKeys.lists(),
    });
    for (const [, page] of entries) {
      const patient = page?.items.find((candidate) =>
        candidate.id === String(patientId)
      );
      if (patient) return patient;
    }
  }

  function reconcilePatient(updatedPatient: Patient) {
    const entries = queryClient.getQueriesData<PatientPage>({
      queryKey: patientKeys.lists(),
    });

    for (const [queryKey, current] of entries) {
      if (!current) continue;

      const filters = queryKey[2] as PatientFilters | undefined;
      const statusFilter = filters?.status;
      const containsPatient = current.items.some(
        (patient) => patient.id === updatedPatient.id,
      );

      if (statusFilter && statusFilter !== "all") {
        if (updatedPatient.status !== statusFilter) {
          if (containsPatient) {
            queryClient.setQueryData<PatientPage>(queryKey, {
              ...current,
              items: current.items.filter(
                (patient) => patient.id !== updatedPatient.id,
              ),
            });
          }
        } else if (containsPatient) {
          queryClient.setQueryData<PatientPage>(queryKey, {
            ...current,
            items: current.items.map((patient) =>
              patient.id === updatedPatient.id
                ? updatedPatient
                : patient
            ),
          });
        }
      } else {
        queryClient.setQueryData<PatientPage>(queryKey, {
          ...current,
          items: current.items.map((patient) =>
            patient.id === updatedPatient.id
              ? updatedPatient
              : patient
          ),
        });
      }
    }
  }

  return useMutation({
    mutationFn: async (variables: StatusMutationVariables) => {
      const previous =
        patientStatusQueues.get(variables.patientId) ??
        Promise.resolve();
      const queued = previous.catch(() => undefined).then(() => {
        const latestCachedPatient = getCachedPatient(variables.patientId);
        const expectedVersion =
          latestCachedPatient?.version ?? variables.expectedVersion;
        return updatePatientStatus(
          variables.patientId,
          variables.status,
          expectedVersion,
        ).then((updatedPatient) => updatedPatient);
      });
      patientStatusQueues.set(variables.patientId, queued);
      try {
        return await queued;
      } finally {
        if (patientStatusQueues.get(variables.patientId) === queued) {
          patientStatusQueues.delete(variables.patientId);
        }
      }
    },
    onMutate: async ({ patientId }: StatusMutationVariables) => {
      await queryClient.cancelQueries({ queryKey: patientKeys.lists() });
      await queryClient.cancelQueries({
        queryKey: patientKeys.detail(String(patientId)),
      });
      return undefined;
    },
    onSuccess: (updatedPatient) => {
      reconcilePatient(updatedPatient);
      void queryClient.invalidateQueries({
        queryKey: patientKeys.detail(String(updatedPatient.id)),
      });
      void queryClient.invalidateQueries({
        queryKey: patientKeys.lists(),
      });
    },
    onError: (error, variables) => {
      if (error instanceof PatientVersionConflictError) {
        const conflict = error;
        if (conflict.latestPatient) {
          reconcilePatient(conflict.latestPatient);
        }
      }

      void queryClient.invalidateQueries({
        queryKey: patientKeys.detail(String(variables.patientId)),
      });
      void queryClient.invalidateQueries({ queryKey: patientKeys.lists() });
    },
  });
}
