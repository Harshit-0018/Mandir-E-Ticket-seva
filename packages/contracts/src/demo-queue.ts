import { z } from "zod";
const stamp = z.iso.datetime().nullable();
export const DemoQueueRecord = z.object({
  templeId: z.uuid(),
  day: z.iso.date(),
  number: z.int(),
  pax: z.int(),
  joinedAt: z.iso.datetime(),
  calledAt: stamp,
  servedAt: stamp,
  leftAt: stamp,
});
export const QueueJoin = z.object({ action: z.literal("join") }).strict();
export const QueueChange = z.discriminatedUnion("action", [
  QueueJoin,
  z.object({ action: z.literal("leave"), ticket: z.uuid() }).strict(),
]);
export type QueueChange = z.infer<typeof QueueChange>;
export const QueueGate = z.discriminatedUnion("action", [
  z.object({ action: z.literal("call"), day: z.iso.date(), number: z.int().positive() }).strict(),
  z.object({ action: z.literal("scan"), ticket: z.uuid() }).strict(),
]);
export type QueueGate = z.infer<typeof QueueGate>;
export const QueueResult = z.object({ ok: z.literal(true) });
export const DemoBoard = z.object({
  day: z.iso.date(),
  asOf: z.iso.datetime(),
  paused: z.boolean(),
  line: z.array(z.object({ number: z.int(), pax: z.int(), joinedAt: z.iso.datetime() })).optional(),
  waiting: z.int(),
  people: z.int(),
  served: z.int(),
  groupsServed: z.int(),
  missed: z.int(),
  meanWait: z.int().nullable(),
  next: z.int().nullable(),
  called: z.int().nullable(),
  calledPax: z.int().nullable(),
  deadline: stamp,
  mine: z
    .object({
      ticket: z.uuid(),
      number: z.int(),
      pax: z.int(),
      state: z.enum(["WAITING", "CALLED", "SERVED", "EXPIRED"]),
      ahead: z.int(),
      minutes: z.int().nullable(),
      deadline: stamp,
    })
    .nullable(),
});
export type DemoBoard = z.infer<typeof DemoBoard>;
