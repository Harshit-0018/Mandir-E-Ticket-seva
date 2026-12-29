/** The provider refused the request or the circuit prevented a send. */
export class DeliveryDeferred extends Error {
  constructor(readonly retryAfterMs: number) {
    super("Provider cooling down");
  }
}
