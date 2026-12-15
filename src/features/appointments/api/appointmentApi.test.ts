// features/appointments/api/appointmentApi.test.ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAppointment } from "./appointmentApi";

describe("createAppointment", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the same idempotency key when retrying the identical submission", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({
        id: 1,
        patientId: 123,
        date: "2030-01-10",
        time: "10:30",
        status: "scheduled",
        reason: "",
      }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    ));

    const payload = {
      patientId: 123,
      date: "2030-01-10",
      time: "10:30",
      reason: "",
      appointmentType: "Consultation",
      idempotencyKey: "stable-key",
    };

    await createAppointment(payload);
    await createAppointment(payload);

    const calls = vi.mocked(fetch).mock.calls;
    expect(calls).toHaveLength(2);
    expect((calls[0][1]?.headers as Record<string, string>)["Idempotency-Key"]).toBe("stable-key");
    expect((calls[1][1]?.headers as Record<string, string>)["Idempotency-Key"]).toBe("stable-key");
  });
});
