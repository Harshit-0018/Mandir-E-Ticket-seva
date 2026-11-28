import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DRIZZLE, type Database } from "../../infra/database/database.module.js";
import { type Harness, startHarness } from "../../test-support/harness.js";
import { MAX_ATTEMPTS } from "./application/outbox.js";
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
      lastError: "provider down",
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
});
