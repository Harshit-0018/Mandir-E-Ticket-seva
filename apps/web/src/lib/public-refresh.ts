/** Read-only refreshes. Keep critical status feeds active even in hidden tabs. */
export function publicRefresh<T>(
  interval: number,
  read: (signal: AbortSignal) => Promise<T>,
  receive: (value: T) => void,
  failed: () => void,
  pauseHidden = false,
) {
  let stopped = false;
  let active: AbortController | undefined;
  const refresh = async () => {
    if (stopped || active || (pauseHidden && document.hidden)) return;
    const controller = new AbortController();
    active = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const value = await read(controller.signal);
      if (!stopped && !controller.signal.aborted) receive(value);
    } catch {
      if (!stopped && active === controller) failed();
    } finally {
      clearTimeout(timeout);
      if (active === controller) active = undefined;
    }
  };
  const visibility = () => {
    if (!document.hidden) void refresh();
    else if (pauseHidden) {
      active?.abort();
      active = undefined;
    }
  };
  const timer = setInterval(() => void refresh(), interval);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("online", refresh);
  void refresh();
  return () => {
    stopped = true;
    active?.abort();
    clearInterval(timer);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("online", refresh);
  };
}
