import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Графіки відключень HOE",
    short_name: "HOE графіки",
    description:
      "Погодинні відключення Хмельницькобленерго для однієї черги",
    start_url: "/",
    display: "standalone",
    background_color: "#090c10",
    theme_color: "#090c10",
    lang: "uk",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
