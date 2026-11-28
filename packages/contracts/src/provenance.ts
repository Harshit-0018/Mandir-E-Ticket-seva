import { z } from "zod";

/**
 * Data classes for every crowd / wait-time value (ADR-017).
 * The UI and API must never present a value without its class.
 */
export const DataClass = z.enum(["OBSERVED", "ESTIMATED", "HISTORICAL", "FORECAST", "SIMULATED"]);
export type DataClass = z.infer<typeof DataClass>;

export const DATA_CLASSES = DataClass.options;

/**
 * Taint propagation: a value derived from any SIMULATED input is SIMULATED,
 * regardless of the method's nominal class.
 */
export function deriveDataClass(nominal: DataClass, inputs: readonly DataClass[]): DataClass {
  return inputs.includes("SIMULATED") ? "SIMULATED" : nominal;
}

/** Builds a schema for a value wrapped with provenance metadata. */
export function provenanced<T extends z.ZodType>(value: T) {
  return z
    .object({
      value,
      dataClass: DataClass,
      asOf: z.iso.datetime(),
      sourceIds: z.array(z.string()).min(1),
      confidence: z.number().min(0).max(1).optional(),
      sampleSize: z.number().int().nonnegative().optional(),
      method: z.string().optional(),
      stale: z.boolean(),
    })
    .refine((v) => v.dataClass === "OBSERVED" || v.confidence !== undefined, {
      message: "Non-observed values must declare a confidence",
      path: ["confidence"],
    });
}

export type ProvenancedValue<T> = {
  value: T;
  dataClass: DataClass;
  asOf: string;
  sourceIds: string[];
  confidence?: number;
  sampleSize?: number;
  method?: string;
  stale: boolean;
};
