import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DRIZZLE, type Database } from "../../infra/database/database.module.js";
import { type Harness, startHarness } from "../../test-support/harness.js";
import { MAX_ATTEMPTS, OutboxDispatcher } from "./application/outbox.js";
import { OutboxWriter } from "./index.js";
import { outbox } from "./infra/schema.js";

describe("transactional outbox", () => {
  let h: Harness;
  let db: Database;
  let writer: OutboxWriter;

  beforeAll(async () => {
    h = await startHarness();
    db = h.app.get(DRIZZLE);
    writer = h.app.get(OutboxWriter);
  });
  afterAll(() => h.close());

  const enqueue = (eventType: string, payload: Record<string, unknown> = {}) =>
    db.transaction((tx) =>
      writer.enqueue(tx, { eventType, aggregateType: "test", aggregateId: randomUUID(), payload }),
    );

  it("does not publish events from a rolled-back transaction", async () => {
    const type = `test.rollback.${randomUUID()}`;
    await expect(
      db.transaction(async (tx) => {
        await writer.enqueue(tx, { eventType: type, aggregateType: "test", aggregateId: "1", payload: {} });
        throw new Error("use case failed");
      }),
    ).rejects.toThrow("use case failed");
    expect(await db.select().from(outbox).where(eq(outbox.eventType, type))).toHaveLength(0);
  });

  it("delivers each event exactly once even with concurrent dispatchers", async () => {
    const type = `test.concurrent.${randomUUID()}`;
    const seen: string[] = [];
    h.dispatcher.register(type, async (e) => {
      seen.push(e.id);
      await new Promise((r) => setTimeout(r, 5));
    });
    const ids = await Promise.all(Array.from({ length: 20 }, () => enqueue(type)));
    await Promise.all([h.dispatcher.runOnce(), h.dispatcher.runOnce(), h.dispatcher.runOnce()]);
    await h.dispatcher.runOnce();
    expect(seen.sort()).toEqual([...ids].sort());
  });

  it("retries failures with backoff and gives up after the maximum attempts", async () => {
    const type = `test.failing.${randomUUID()}`;
    h.dispatcher.register(type, () => Promise.reject(new Error("provider down")));
    const id = await enqueue(type);

    await h.dispatcher.runOnce();
    let [row] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(row).toMatchObject({
      attempts: 1,
      lastError: "Delivery failed",
      dispatchedAt: null,
      failedAt: null,
    });
    expect(row!.availableAt.getTime()).toBeGreaterThan(Date.now());

    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      await db
        .update(outbox)
        .set({ availableAt: new Date(Date.now() - 1000) })
        .where(eq(outbox.id, id));
      await h.dispatcher.runOnce();
    }
    [row] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(row!.attempts).toBe(MAX_ATTEMPTS);
    expect(row!.failedAt).not.toBeNull();
  });

  it("redacts declared secret fields after delivery", async () => {
    const type = `test.redact.${randomUUID()}`;
    let delivered: Record<string, unknown> = {};
    h.dispatcher.register(type, async (e) => {
      delivered = e.payload;
    });
    const id = await db.transaction((tx) =>
      writer.enqueue(tx, {
        eventType: type,
        aggregateType: "test",
        aggregateId: "1",
        payload: { secret: "s3cr3t", keep: 1 },
        redactAfterDispatch: ["secret"],
      }),
    );
    await h.dispatcher.runOnce();
    expect(delivered).toEqual({ secret: "s3cr3t", keep: 1 });
    const [row] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(row!.payload).toEqual({ keep: 1 });
  });

  it("releases database locks during delivery and retries only unfinished channels", async () => {
    const type = "test.split." + randomUUID();
    let email = 0,
      push = 0;
    const id = await enqueue(type, { keep: true });
    h.dispatcher.register(type, async (e) => {
      expect(e.payload).toEqual({ keep: true });
      email++;
      if (email === 1) throw new Error("private payload");
    });
    h.dispatcher.register(
      type,
      async () => {
        await db.transaction(async (tx) => {
          await tx.select().from(outbox).where(eq(outbox.id, id)).for("update", { noWait: true });
        });
        push++;
      },
      "push",
    );
    await h.dispatcher.runOnce();
    const [failed] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(failed?.lastError).toBe("Delivery failed");
    expect(push).toBe(1);
    await db
      .update(outbox)
      .set({ availableAt: new Date(0) })
      .where(eq(outbox.id, id));
    await h.dispatcher.runOnce();
    const [sent] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(sent?.dispatchedAt).not.toBeNull();
    expect(sent?.payload).toEqual({ keep: true });
    expect([email, push]).toEqual([2, 1]);
  });

  it("recovers an expired claim and fences the previous worker", async () => {
    const type = "test.restart." + randomUUID();
    const id = await enqueue(type);
    let calls = 0;
    h.dispatcher.register(type, async () => {
      if (++calls === 1) {
        await db
          .update(outbox)
          .set({ availableAt: new Date(0) })
          .where(eq(outbox.id, id));
        await h.dispatcher.runOnce();
        throw new Error("late failure");
      }
    });
    await h.dispatcher.runOnce();
    const [sent] = await db.select().from(outbox).where(eq(outbox.id, id));
    expect(calls).toBe(2);
    expect(sent?.dispatchedAt).not.toBeNull();
    expect(sent?.lastError).toBeNull();
    expect(sent?.attempts).toBe(1);
  });

  it("prioritises emergency and booking work over routine events", async () => {
    const worker = new OutboxDispatcher(db);
    const routine = "test.routine." + randomUUID();
    const types = [routine, "booking.confirmed", "operations.emergency_started"];
    const seen: string[] = [];
    for (const type of types) {
      worker.register(type, async (event) => {
        seen.push(event.eventType);
      });
      await enqueue(type);
    }
    for (let i = 0; i < 3; i++) await worker.runOnce(1);
    expect(seen).toEqual([...types].reverse());
  });

  it("processes independent events in parallel with bounded concurrency", async () => {
    let running = 0,
      peak = 0;
    const type = "test.parallel." + randomUUID();
    h.dispatcher.register(type, async () => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 120));
      running--;
    });
    for (let i = 0; i < 6; i++) await enqueue(type);
    await h.dispatcher.runOnce();
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(3);
  });
});
