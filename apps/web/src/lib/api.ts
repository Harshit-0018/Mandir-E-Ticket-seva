/** Browser-visible API base (used for links and client-side calls). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Server-side API base: an internal address when the web server runs next to the API. */
export const SERVER_API_URL = process.env.API_INTERNAL_URL ?? API_URL;
