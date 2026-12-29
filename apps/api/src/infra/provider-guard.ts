import { DeliveryDeferred } from "./delivery-deferred.js";
/** One per provider, per process. Never automatically repeat a request with an uncertain result. */
export class ProviderGuard {
  private failures = 0;
  private until = 0;
  private probing = false;

  async request(send: () => Promise<Response>): Promise<Response> {
    const wait = this.until - Date.now();
    if (wait > 0 || this.probing) throw new DeliveryDeferred(Math.max(1000, wait));
    const probe = this.until !== 0;
    if (probe) this.probing = true;
    try {
      const response = await send();
      if (response.status === 429 || response.status >= 500) {
        const raw = response.headers.get("retry-after");
        const delay = raw && /^\d+$/.test(raw) ? Number(raw) * 1000 : raw ? Date.parse(raw) - Date.now() : 0;
        this.recordFailure(delay, response.status === 429);
        if (this.until > Date.now()) {
          void response.body?.cancel().catch(() => undefined);
          throw new DeliveryDeferred(this.until - Date.now());
        }
      } else if (probe || !this.until) {
        this.failures = 0;
        this.until = 0;
      }
      return response;
    } catch (error) {
      if (!this.until || this.until <= Date.now()) this.recordFailure(0, false);
      throw error;
    } finally {
      if (probe) this.probing = false;
    }
  }

  private recordFailure(delay: number, limited: boolean) {
    this.failures++;
    if (limited || delay > 0 || this.failures >= 3 || this.probing)
      this.until = Math.max(this.until, Date.now() + Math.min(3600000, Math.max(30000, delay || 0)));
  }
}
