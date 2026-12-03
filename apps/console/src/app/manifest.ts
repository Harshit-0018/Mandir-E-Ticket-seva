import type { MetadataRoute } from "next";

/** Lets gate staff install the console (and its scanner) on a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mandir Darshan Seva Console",
    short_name: "MDS Console",
    description: "Temple console and gate pass scanner",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF8F3",
    theme_color: "#B5400F",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
