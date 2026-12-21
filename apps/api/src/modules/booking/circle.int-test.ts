import { afterAll, beforeAll, it, expect } from "vitest";
import { CircleState, AccountExport } from "@mds/contracts";
import { randomUUID } from "node:crypto";
import {
  type Harness,
  type Agent,
  ORIGIN,
  startHarness,
  signIn,
  uniqueEmail,
} from "../../test-support/harness.js";
let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(async () => {
  await h.close();
});
const url = "/v1/me/circle";
const act = (agent: Agent, data: Record<string, unknown>) => agent.post(url).set("origin", ORIGIN).send(data);
const view = async (a: Agent) => CircleState.parse((await a.get(url).expect(200)).body.circle);
it("consumes invitations once, separates permissions and respects deletion", async () => {
  const a = await signIn(h, uniqueEmail("org")),
    b = await signIn(h, uniqueEmail("guest")),
    outsider = await signIn(h, uniqueEmail("outside"));
  await act(a, { action: "create", alias: "Asha" }).expect(200);
  const initial = (await view(a))!,
    circle = initial.id;
  await act(outsider, { action: "signal", circle, signal: "safe" }).expect(409);
  const invite = async () =>
    (await act(a, { action: "invite", circle }).expect(200)).body.invite.code as string;
  const old = await invite();
  const code = await invite();
  await act(b, { action: "join", alias: "B", code: old }).expect(409);
  await act(b, { action: "join", alias: "asha", code }).expect(409);
  const results = await Promise.all([
    act(b, { action: "join", alias: "B", code }),
    act(outsider, { action: "join", alias: "C", code }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const guest = results[0]!.status === 200 ? b : outsider;
  await act(guest, { action: "invite", circle }).expect(403);
  await act(guest, { action: "meeting", circle, meeting: "desk" }).expect(403);
  await act(guest, { action: "respond", circle, version: randomUUID(), answer: "going", rest: true }).expect(
    409,
  );
  await act(guest, {
    action: "respond",
    circle,
    version: initial.version,
    answer: "going",
    rest: true,
  }).expect(200);
  await act(guest, { action: "signal", circle, signal: "safe" }).expect(200);
  const data = (await view(a))!,
    other = data.members.find((x) => !x.me)!;
  expect(other).toMatchObject({ rest: true, answer: "going", signal: "safe" });
  expect(JSON.stringify(data)).not.toContain(code);
  expect(JSON.stringify(data)).not.toContain("userId");
  expect(AccountExport.parse((await guest.get("/v1/me/export").expect(200)).body).circle).toMatchObject({
    signal: "safe",
    rest: true,
  });
  await act(a, { action: "transfer", circle, member: other.id }).expect(200);
  await act(a, { action: "invite", circle }).expect(403);
  await a.delete("/v1/me").set("origin", ORIGIN).send({ confirm: "DELETE" }).expect(204);
  expect((await view(guest))?.members).toHaveLength(1);
  await act(guest, { action: "leave", circle }).expect(200);
  await act(guest, { action: "create", alias: "New" }).expect(200);
}, 60000);
