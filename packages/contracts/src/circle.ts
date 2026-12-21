import { z } from "zod";
const name = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u);
const slug = z.string().regex(/^[a-z0-9-]{1,120}$/);
const plan = z
  .object({ temples: z.array(slug).min(1).max(5), date: z.iso.date(), to: z.iso.date().optional() })
  .strict();
const meeting = z.enum(["gate", "desk", "parking", "none"]);
const signal = z.enum(["arrived", "safe", "none"]);
const answer = z.enum(["maybe", "going", "away"]);
const id = z.uuid();
const base = { circle: id };
export const CircleAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), alias: name }),
  z.strictObject({ action: z.literal("join"), alias: name, code: id }),
  z.strictObject({ ...base, action: z.literal("invite") }),
  z.strictObject({ ...base, action: z.literal("revoke") }),
  z.strictObject({ ...base, action: z.literal("leave") }),
  z.strictObject({ ...base, action: z.literal("transfer"), member: id }),
  z.strictObject({ ...base, action: z.literal("remove"), member: id }),
  z.strictObject({ ...base, action: z.literal("plan"), plan }),
  z.strictObject({ ...base, action: z.literal("suggest"), plan: plan.nullable() }),
  z.strictObject({ ...base, action: z.literal("meeting"), meeting }),
  z.strictObject({ ...base, action: z.literal("signal"), signal }),
  z.strictObject({ ...base, action: z.literal("respond"), answer, rest: z.boolean(), version: id }),
  z.strictObject({
    ...base,
    action: z.literal("share"),
    ref: z
      .string()
      .regex(/^[0-9A-HJKMNP-TV-Z]{10}$/)
      .nullable(),
  }),
]);
export type CircleAction = z.infer<typeof CircleAction>;
const profile = z.object({
  alias: name,
  answer,
  rest: z.boolean(),
  signal,
  at: z.iso.datetime().nullable(),
  suggestion: plan.nullable(),
});
export const CircleExport = profile.extend({
  organiser: z.boolean(),
  meeting,
  plan: plan.nullable(),
  sharedRef: z.string().nullable(),
});
export const CircleState = z
  .object({
    id,
    version: id,
    asOf: z.iso.datetime(),
    inviteUntil: z.iso.datetime().nullable(),
    meeting,
    plan: plan.nullable(),
    members: z.array(
      profile.extend({
        id,
        me: z.boolean(),
        organiser: z.boolean(),
        visit: z
          .object({
            name: z.string(),
            demo: z.boolean(),
            starts: z.iso.datetime(),
            ends: z.iso.datetime(),
            pax: z.int(),
            queue: z.enum(["WAITING", "CALLED", "PAUSED"]).nullable(),
            ahead: z.int().nullable(),
            deadline: z.iso.datetime().nullable(),
          })
          .nullable(),
      }),
    ),
  })
  .nullable();
export type CircleState = z.infer<typeof CircleState>;
export type CirclePlan = NonNullable<CircleState>["plan"];
export const CircleResult = z.object({
  invite: z.object({ code: id, expires: z.iso.datetime() }).nullable(),
});
export const CircleView = z.object({ circle: CircleState });
