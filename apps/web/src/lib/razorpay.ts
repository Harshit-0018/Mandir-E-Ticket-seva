/** Razorpay Checkout in the browser (ADR-047). The script is added by our own code, so the page's CSP allows it. */
export type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type Instance = { open(): void; on(event: "payment.failed", cb: (e: unknown) => void): void };
type Ctor = new (options: Record<string, unknown>) => Instance;

let loading: Promise<Ctor> | null = null;

export function loadCheckout(): Promise<Ctor> {
  const w = window as unknown as { Razorpay?: Ctor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  loading ??= new Promise<Ctor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Razorpay not available")));
    s.onerror = () => {
      loading = null;
      reject(new Error("Could not load Razorpay"));
    };
    document.head.appendChild(s);
  });
  return loading;
}
