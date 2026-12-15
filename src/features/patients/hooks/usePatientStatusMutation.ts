// features/patients/hooks/usePatientStatusMutation.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PatientVersionConflictError,
  updatePatientStatus,
} from "../api/patientsApi";
import type { PatientPage } from "../api/patientsApi";
import type { Patient, PatientStatus } from "../types/patient";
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
    queryClient.setQueriesData<PatientPage>(
      { queryKey: patientKeys.lists() },
      (current) => {
        if (!current) return current;
        return {
          ...current,
          items: current.items.map((patient) =>
            patient.id === updatedPatient.id
              ? updatedPatient
              : patient
          ),
        };
      },
    );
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
        ).then((updatedPatient) => {
          reconcilePatient(updatedPatient);
          return updatedPatient;
        });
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
