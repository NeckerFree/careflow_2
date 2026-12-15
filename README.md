# CareFlow

CareFlow is a React and TypeScript application for managing patients and appointments.

## Features

- Search patients by name or identification.
- Filter patients by active, inactive, or critical status.
- Sort patients by name or registration date.
- Paginate patient results.
- Open patient details and medical history.
- Update patient status with optimistic concurrency.
- Schedule appointments through a validated three-step workflow.
- Share selected-patient state across the patient and appointment features.
- Preserve URL-based patient search and filter state.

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

In another terminal, start the Python API:

```powershell
py backend\app.py
```

Or start both together:

```powershell
npm.cmd run dev:full
```

Install backend dependencies:

```powershell
py -m pip install -r backend\requirements.txt
```

Production checks:

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd test
npm.cmd run test:e2e
py -m pytest backend/test_app.py -q
```

The Playwright browser can be installed with:

```powershell
npx.cmd playwright install chromium
```

## Application Architecture

The application uses feature-based modules. Components, hooks, APIs, types, stores, and utilities belong to the feature that owns them.

```text
src/
  app/
    providers/       Application providers
    router.tsx       Route definitions
  features/
    patients/
      api/
      components/
      hooks/
      stores/
      types/
      utils/
      index.ts       Public patient feature exports
    appointments/
      api/
      components/
      hooks/
      types/
      utils/
      workflows/
      index.ts       Public appointment feature exports
  test/
    setup.ts         Vitest browser and matcher setup
e2e/
  appointments.spec.ts
backend/
  app.py
  requirements.txt
  test_app.py
  careflow.db
```

## Python and SQLite Backend

The backend is a Flask API backed by SQLite.

The database is created and seeded automatically at `backend/careflow.db`. Set `CAREFLOW_DB` to use another SQLite file:

```powershell
$env:CAREFLOW_DB = "C:\data\careflow.db"
py backend\app.py
```

### API routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/patients` | List patients |
| `GET` | `/api/patients/:id` | Read patient details |
| `GET` | `/api/patients/:id/medical-history` | Read medical history |
| `PATCH` | `/api/patients/:id/status` | Update status with `expectedVersion` |
| `GET` | `/api/appointments` | List appointments |
| `POST` | `/api/appointments` | Create an appointment |

Frontend API calls use `VITE_API_BASE_URL` and default to `http://127.0.0.1:5000/api`. Copy `.env.example` to `.env` to override the local backend URL.

The backend uses SQLite transactions for status updates. A mismatch between `expectedVersion` and the stored patient version returns `409` with the latest patient. Appointment creation validates the patient, date, time, and type, and uses `Idempotency-Key` to return the original appointment for repeated submissions.

## State Ownership

State is owned according to the category that created it:

| State | Owner |
|---|---|
| Patient records | TanStack React Query |
| Patient search and filters | URL search parameters |
| Selected patient across features | Zustand patient UI store |
| Appointment draft | `useReducer` in `AppointmentManagement` |
| Appointment server data | TanStack React Query |
| Modal visibility | Local component state |
| React Query cache | TanStack React Query |
| Appointment workflow step | Appointment workflow reducer |
| Workflow transitions | Appointment workflow reducer |

This separation avoids storing server records in component state or duplicating query cache data in Zustand.

## Routing and Providers

`AppProviders` supplies:

- `BrowserRouter` for application routes.
- `QueryClientProvider` for React Query.

The router provides:

- `/app/patients` for patient management.
- `/app/appointments` for appointment management.
- `/` as the patient-management entry point.

The appointment route reads `?patientId=` and applies it to the shared patient store.

## Feature Barrels

Each feature exposes its supported public API through `index.ts`.

- `src/features/patients/index.ts`
- `src/features/appointments/index.ts`

Application code imports from these barrels instead of private implementation paths. This provides stable dependencies, simpler mocking, and fewer circular import risks.

## Patient Management

Patient server data is loaded through `usePatients`, which calls `getPatients` and applies client-side search, status filtering, sorting, and pagination.

Shareable state is represented in the URL:

- `search`
- `status`
- `sort`
- `order`
- `page`

Selecting a patient updates `usePatientUiStore`. Patient details and medical history consume the selected patient ID through React Query hooks.

## Optimistic Concurrency

Patient records contain a `version` field. Patient status updates send:

```ts
{
  status: "active" | "inactive" | "critical",
  expectedVersion: number
}
```

If another user updates the patient, the backend can return HTTP `409 Conflict`. The UI:

- Shows a conflict message.
- Does not silently accept stale optimistic data.
- Requires a retry using the latest server version.
- Keeps non-conflicting cached patient records intact.
- Reconciles a latest patient included in the 409 response.
- Invalidates and refetches patient lists and details after conflict or server failure.

### Mutation scenarios

- **Success:** The mutation response replaces matching patients in every patient list.
- **HTTP 500:** The cache remains unchanged and patient queries are invalidated for reconciliation. The UI exposes a retry action.
- **HTTP 409:** The UI reports the conflict, reconciles an included latest patient when available, and invalidates patient queries.
- **Rapid submissions:** Mutations for the same patient are serialized. Each request resolves the latest cached version immediately before submission.
- **Another user changes the patient:** A stale `expectedVersion` is rejected by the backend with 409. The UI requires explicit review/retry rather than overwriting the external change.

Concurrent test scenario:

1. User A opens patient `123` at version `4`.
2. User B updates the patient and advances its version.
3. User A submits a status change using version `4`.
4. The API returns `409`.
5. User A refreshes or receives the latest record before retrying with its new version.

## Appointment Workflow

`AppointmentManagement` owns a reducer-backed draft with three steps:

1. Patient, date, time, and appointment type.
2. Reason for visit, notes, and optional information.
3. Review and confirmation.

The reducer preserves fields during backward and forward navigation. Step 1 blocks invalid transitions. The review step submits through `useCreateAppointment`.

Changing the globally selected patient during an active draft:

- Does not automatically replace the appointment draft.
- Shows an explicit adoption notice.
- Allows the user to keep the existing draft or adopt the new patient.

## Appointment API

Appointment creation uses:

- `appointmentApi.ts` for the HTTP request.
- `useCreateAppointment.ts` for the React Query mutation.
- `CreateAppointment` for the mutation payload.

Creation is repeatable through an idempotency key. The key remains stable while the draft fingerprint is unchanged, preventing duplicate submissions during retry.

Server validation responses support field errors. HTTP 400 and 422 responses are converted into `AppointmentApiError`, allowing the UI to display both a general message and field-specific errors.

Network or server failures preserve the draft. Pending submissions disable duplicate submit actions.

## Cross-Feature Interaction

Patients and appointments communicate through the public feature barrels and the Zustand selected-patient store.

The patient details page links to the appointment route with a `patientId`. The appointment route resolves that ID and initializes the workflow from the shared selection. The draft remains independent, preventing a patient change from silently corrupting entered information.

## Testing Strategy

The project uses a testing pyramid:

- **Pure unit tests:** Reducer transitions and patient filtering.
- **Component interaction tests:** Workflow validation and backward-navigation behavior.
- **Hook integration tests:** React Query mutation cache behavior.
- **API integration tests:** Fetch payloads and HTTP 409 handling.
- **End-to-end tests:** Complete browser workflows.

Tests follow FIRST principles:

- **Fast:** Vitest and mocked HTTP responses avoid real network dependencies.
- **Independent:** Tests create isolated query clients and reset browser mocks.
- **Repeatable:** Fixed patients, dates, payloads, and responses.
- **Self-validating:** Assertions verify UI, cache, API, and returned data.
- **Timely:** Tests target behavior as soon as the implementation boundary is stable.

## Test Locations

- Unit and component tests: files next to implementation modules in `src/features/**/*.test.ts` and `src/features/**/*.test.tsx`.
- Vitest setup: `src/test/setup.ts`.
- Vitest configuration: `vite.config.ts`.
- End-to-end tests: `e2e/appointments.spec.ts`.
- Playwright configuration: `playwright.config.ts`.

Example concurrency test:

```ts
// Mock patient version 4 in the React Query cache.
// Submit expectedVersion 4.
// Return HTTP 409 when the server's current version is 5.
// Assert no stale status is written and the conflict is visible.
```

This verifies that stale writes are rejected rather than silently overwriting another user's change.
