import { store } from "./storage";

export const passKey = "mds.passes";
let active: symbol | null = null;
let tail = Promise.resolve();
function serial<T>(work: () => Promise<T>) {
  const next = tail.then(work);
  tail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
export function openPassSession() {
  active = Symbol();
}
export function passSession() {
  return active;
}
export function closePassSession() {
  active = null;
  return serial(async () => {
    await Promise.all([store.remove(passKey), store.removeGateLists()]);
  });
}
// Never hold a storage lock across a network request. Old callbacks cannot populate a new session.
export function inPassSession<T>(id: symbol | null, empty: T, work: () => Promise<T>) {
  return serial(async () => {
    if (!id || id !== active) return empty;
    const result = await work();
    return id === active ? result : empty;
  });
}
