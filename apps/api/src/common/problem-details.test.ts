import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ProblemDetails } from "@mds/contracts";
import { describe, expect, it } from "vitest";
import { AppException } from "./app-exception.js";
import { toProblemDetails } from "./problem-details.js";

describe("toProblemDetails", () => {
  it("maps AppException with its stable code, status and field errors", () => {
    const p = toProblemDetails(
      new AppException("SLOT_FULL", 409, "Slot is full", "No capacity for 4 devotees"),
      "/v1/holds",
      "trace-1",
    );
    expect(p).toMatchObject({
      status: 409,
      code: "SLOT_FULL",
      title: "Slot is full",
      detail: "No capacity for 4 devotees",
      instance: "/v1/holds",
      traceId: "trace-1",
    });
    expect(p.type).toMatch(/\/errors\/slot-full$/);
    expect(ProblemDetails.safeParse(p).success).toBe(true);
  });

  it("maps Nest HttpExceptions to the matching code", () => {
    expect(toProblemDetails(new NotFoundException(), "/x").code).toBe("NOT_FOUND");
    const v = toProblemDetails(new BadRequestException(["name: Required", "age: Too small"]), "/x");
    expect(v.code).toBe("VALIDATION_FAILED");
    expect(v.errors).toEqual([
      { path: "name", message: "Required" },
      { path: "age", message: "Too small" },
    ]);
  });

  it("hides internal details of unknown errors", () => {
    const p = toProblemDetails(new Error("db password is hunter2"), "/x");
    expect(p.status).toBe(500);
    expect(p.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(p)).not.toContain("hunter2");
  });
});
