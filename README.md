# CareFlow

CareFlow is a React and TypeScript application for managing patients and appointments.

## Features

- Search, filter, sort, and paginate patients.
- Open patient details and medical history.
- Update patient status with optimistic-concurrency version checks.
- Select a patient across patient and appointment workflows.
- Preserve URL-owned patient list state.
- Create appointments through a guarded three-step workflow.
- Open appointment creation in a reusable modal.

## Technology

- React 19
- TypeScript
- Vite
- React Router
- TanStack React Query
- Zustand
- Vitest and Testing Library
- Playwright
- Flask
- SQLite

## Getting Started

Install dependencies:

```powershell
npm.cmd install
```

Start the development server:

```powershell
npm.cmd run dev
```

In another terminal:

```powershell
py backend\app.py
```

Or start both services:

```powershell
npm.cmd run dev:full
```

Production checks:

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
npm.cmd run test:e2e
py -m pytest backend/test_app.py -q
```

## Application Architecture

The application uses feature-based modules.

```text
src/
  app/
    providers/
    router.tsx
  features/
    patients/
      api/
      components/
      hooks/
      queries/
      stores/
      types/
      utils/
      index.ts
    appointments/
      api/
      components/
      hooks/
      queries/
      stores/
      types/
      workflows/
      index.ts
  shared/
    api/
    components/
  test/
e2e/
backend/
```

### Architecture decisions

1. **Feature ownership**

   Patients and appointments own their APIs, hooks, components, types, stores, and workflows. Shared code contains infrastructure and reusable presentation components only.

2. **Intentional public barrels**

   Each feature exposes a controlled public interface through `index.ts`. Consumers do not import another feature's internal stores, APIs, utilities, or components.

3. **URL-owned patient list state**

   Search, status, sorting, sort direction, and page are stored in URL search parameters. This makes list state bookmarkable and restores it through browser navigation.

4. **Server-side patient filtering**

   Flask and SQLite filter, sort, count, and paginate patients. The frontend sends normalized `PatientFilters` through `getPatients` and does not duplicate filtering or pagination.

5. **TanStack Query for server data**

   Patient and appointment server records remain in TanStack Query. `usePatients` returns `{ items, totalPages }`, while `useAppointments` returns an appointment array.

6. **Zustand only for shared UI identity**

   Zustand stores the selected patient identity. It does not contain patient server records, appointment server records, filters, or modal state.

7. **Native reusable UI primitives**

   `Modal` and `Button` are reusable shared components. The appointment feature owns appointment modal behavior and the appointment workflow.

## State Ownership

| State category | Owner |
|---|---|
| Patient records | TanStack React Query |
| Patient search and filters | URL search parameters |
| Selected patient across features | Zustand patient UI store |
| Appointment draft | `useReducer` in `AppointmentManagement` |
| Appointment server data | TanStack React Query |
| Modal visibility | Appointment feature state or local parent state |
| React Query cache | TanStack React Query |
| Appointment step and transitions | Appointment workflow reducer |

## Routing and Providers

`AppProviders` supplies `BrowserRouter` and `QueryClientProvider`.

The router provides:

- `/app/patients`
- `/app/appointments`
- `/` and unknown routes as patient-management fallbacks

The appointment route can receive `?patientId=` and synchronize that identity with the patient store.

## Public Feature Interfaces

Feature barrels should export only stable consumers and public types.

The patient barrel exposes patient components, `usePatients`, `useSelectedPatientId`, `useSelectPatient`, and `Patient`.

The appointments barrel exposes `AppointmentManagement`, appointment modal behavior, `useAppointments`, appointment types, filters, and workflow exports.

Internal stores, API functions, query-key implementations, utilities, and workflow test helpers should not be exported unless deliberately part of the public contract.

## Server-Side Patient Lists

`usePatients(filters)` uses the normalized filter object as the TanStack Query key:

```ts
queryKey: patientKeys.list(filters)
queryFn: ({ signal }) => getPatients(filters, { signal })
```

The backend supports:

- `search`
- `status`
- `sort=name|createdAt`
- `order=asc|desc`
- `page`

The response shape is:

```ts
type PatientPage = {
  items: Patient[];
  totalPages: number;
};
```

Changing URL filters creates a deterministic new query key. TanStack Query hashes the object properties and manages cache entries. Returning to an earlier normalized filter can reuse its cached `PatientPage`.

## Patient Status Mutation

Status updates send:

```ts
type UpdatePatientStatusRequest = {
  status: PatientStatus;
  expectedVersion: number;
};
```

This implementation reconciles authoritative server data instead of using optimistic status updates or stale rollback snapshots.

### Successful mutation

The server returns the updated patient and incremented version. The mutation reconciles matching entries in every `PatientPage` cache:

```ts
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
```

This preserves `totalPages`.

### HTTP 500

The cache remains unchanged. The mutation invalidates the affected patient detail and patient list queries so they refetch authoritative server data.

### HTTP 409

HTTP `409` means `expectedVersion` is stale. If the response contains `latestPatient`, the mutation reconciles that record across cached patient pages.

If no latest patient is returned, the UI does not restore a stale snapshot. It invalidates/refetches patient details and lists.

### Rapid mutations

Mutations for the same patient are serialized by a stable shared promise coordinator. Before each request, the latest cached version is read again, preventing rapid local mutations from using the same stale version.

This queue is concurrency coordination in the client. Backend `expectedVersion` checking remains the real concurrency boundary.

## Appointment Workflow

`AppointmentManagement` owns a local reducer-backed draft with three steps:

1. Select patient, date, time, and appointment type.
2. Enter reason, notes, and optional information.
3. Review and confirm.

The draft state contains a single `selectedPatientId: string | null`.

The reducer supports field updates, guarded forward transitions, backward transitions, and reset.

Forward transitions verify:

- A patient is selected.
- A valid appointment type is selected.
- The combined local date/time is in the future.

Validation should accept an injected reference `Date` to make tests deterministic. The UI and backend should use a consistent timezone policy; a UTC date string must not be used as an implicit local timezone boundary.

While submission is pending, editing and backward navigation are disabled. This prevents success handling from resetting draft changes made after submission.

Changing the shared patient selection does not silently replace an existing draft. The UI offers:

- **Keep draft:** preserve all entered values and the draft patient.
- **Use selected patient:** replace only `selectedPatientId`.

Repeated submissions use a stable idempotency key while the submission fingerprint remains unchanged. Server field errors preserve the draft and allow correction/retry.

## API Routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/patients` | Filter, sort, and paginate patients |
| `GET` | `/api/patients/:id` | Read patient details |
| `GET` | `/api/patients/:id/medical-history` | Read medical history |
| `PATCH` | `/api/patients/:id/status` | Update status with `expectedVersion` |
| `GET` | `/api/appointments` | Filter/list appointments |
| `POST` | `/api/appointments` | Create an appointment |

`VITE_API_BASE_URL` defaults to `http://127.0.0.1:5000/api`.

## Testing Strategy

Tests follow FIRST principles:

- **Fast:** Vitest and Testing Library use mocked HTTP responses.
- **Independent:** Each test creates an isolated `QueryClient` and resets Zustand/browser globals.
- **Repeatable:** Workflow tests inject a fixed `Date`.
- **Self-validating:** Assertions inspect UI, cache values, request payloads, and HTTP behavior.
- **Timely:** Reducer, API, hook, component, and end-to-end tests cover the stable boundaries.

Test locations:

- `src/features/**/*.test.ts`
- `src/features/**/*.test.tsx`
- `src/test/setup.ts`
- `e2e/appointments.spec.ts`

Priority test areas:

- Successful patient status reconciliation.
- HTTP 500 cache preservation/refetch.
- HTTP 409 with and without `latestPatient`.
- Rapid same-patient mutation sequencing.
- Shared-patient draft keep/use behavior.
- Backward and forward draft preservation.
- Future combined appointment date/time validation.
- Submission-lock navigation behavior.
- Idempotent appointment retry behavior.

## Production Implementation Priorities

1. **Correct patient cache shape, filter membership, version reconciliation, and mutation queue stability**

   Preserve `PatientPage.items` and `PatientPage.totalPages`, remove patients that no longer match a status-filtered cache, invalidate server-authoritative pagination where local reconstruction would be unreliable, and reconcile returned versions. Serialize same-patient mutations with a shared stable coordinator.

2. **Harden appointment submission and draft behavior**

   Validate combined local date/time on both frontend and backend, enforce atomic idempotency on the backend, lock workflow editing and navigation while an appointment request is pending, and reset the draft only after the corresponding submitted revision succeeds. Do not allow a successful request to reset newer draft edits started while it was pending.

3. **Complete integration and concurrency tests**

   Cover HTTP 200, 500, and 409 behavior; conflict retry and `latestPatient` reconciliation; filtered patient-list membership; overlapping same-patient mutations; pending appointment submission races; and idempotent retry behavior.

Frontend safeguards are necessary for correct UX, but they do not replace backend guarantees. Patient status updates must use atomic version checks, and repeated appointment submissions must be protected atomically by `Idempotency-Key`.
