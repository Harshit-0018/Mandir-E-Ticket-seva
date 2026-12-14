import type { MetadataRoute } from "next";

/**
 * Lets temple staff install the console on a phone's home screen: it opens full screen with its own icon,
 * straight to each person's start page (the scanner for gate staff).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Mandir Darshan Seva Console",
    short_name: "MDS Console",
    description: "Temple operations, gate pass scanner and crowd updates",
    start_url: "/?app=1",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7EBDF",
    theme_color: "#862D27",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Home", url: "/?app=1" }],
  };
}
