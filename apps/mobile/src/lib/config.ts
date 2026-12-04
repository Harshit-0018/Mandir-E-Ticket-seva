/**
 * Where the app talks to. Set at build time (EXPO_PUBLIC_* values are inlined by the bundler):
 * EXPO_PUBLIC_API_URL, e.g. https://api.example.in; EXPO_PUBLIC_WEB_URL for links to the website.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000").replace(/\/$/, "");
