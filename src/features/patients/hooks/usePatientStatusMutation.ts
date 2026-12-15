import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PatientVersionConflictError,
  updatePatientStatus,
} from "../api/patientsApi";
import type { Patient, PatientStatus } from "../types/patient";
import { patientKeys } from "../utils/patientKeys";

type StatusMutationVariables = {
  patientId: number;
  status: PatientStatus;
  expectedVersion: number;
};

export function usePatientStatusMutation() {
  const queryClient = useQueryClient();
  const patientQueues = new Map<number, Promise<unknown>>();

  function getCachedPatient(patientId: number): Patient | undefined {
    const entries = queryClient.getQueriesData<Patient[]>({
      queryKey: patientKeys.lists(),
    });
    for (const [, patients] of entries) {
      const patient = patients?.find((candidate) =>
        candidate.id === String(patientId)
      );
      if (patient) return patient;
    }
  }

  function reconcilePatient(updatedPatient: Patient) {
    for (const [queryKey] of queryClient.getQueriesData<Patient[]>({
      queryKey: patientKeys.lists(),
    })) {
      queryClient.setQueryData<Patient[]>(queryKey, (current) =>
        current?.map((patient) =>
          patient.id === updatedPatient.id ? updatedPatient : patient
        )
      );
    }
  }

  return useMutation({
    mutationFn: async (variables: StatusMutationVariables) => {
      const previous = patientQueues.get(variables.patientId) ?? Promise.resolve();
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
      patientQueues.set(variables.patientId, queued);
      try {
        return await queued;
      } finally {
        if (patientQueues.get(variables.patientId) === queued) {
          patientQueues.delete(variables.patientId);
        }
      }
    },
    onMutate: async ({ patientId }: StatusMutationVariables) => {
      await queryClient.cancelQueries({ queryKey: patientKeys.lists() });
      const previousPatient = getCachedPatient(patientId);
      return { previousPatient };
    },
    onSuccess: (updatedPatient) => {
      reconcilePatient(updatedPatient);
    },
    onError: (error, variables) => {
      if (error instanceof PatientVersionConflictError) {
        const conflict = error;
        if (conflict.latestPatient) reconcilePatient(conflict.latestPatient);
      }

      void queryClient.invalidateQueries({
        queryKey: patientKeys.detail(String(variables.patientId)),
      });
      void queryClient.invalidateQueries({ queryKey: patientKeys.lists() });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: patientKeys.lists() });
    },
  });
}
