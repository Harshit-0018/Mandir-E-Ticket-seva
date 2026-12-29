import express from "express";
import request from "supertest";
import { expect, it } from "vitest";
import { bookingIngress } from "./booking-ingress.js";

it("sheds excess open requests, leaves confirmations accessible and recovers", async () => {
  const app = express();
  const entered = deferred();
  const release = deferred();
  app.post("/holds", bookingIngress(1), async (_req, res) => {
    entered.resolve();
    await release.promise;
    res.sendStatus(201);
  });
  app.post("/bookings", bookingIngress(1), (_req, res) => {
    res.sendStatus(201);
  });
  const first = request(app)
    .post("/holds")
    .expect(201)
    .then(() => true);
  await entered.promise;
  try {
    const response = await request(app).post("/holds").expect(503).expect("Retry-After", "2");
    expect(response.body.code).toBe("SERVICE_UNAVAILABLE");
    await request(app).post("/bookings").expect(201);
  } finally {
    release.resolve();
    await first;
  }
  await request(app).post("/holds").expect(201);
});
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
