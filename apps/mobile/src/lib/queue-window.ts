// Anchor the server interval to request start so network time never extends a call.
export function callWindow(asOf: string, deadline: string | null) {
  const ms = deadline ? Date.parse(deadline) - Date.parse(asOf) : 0;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}
