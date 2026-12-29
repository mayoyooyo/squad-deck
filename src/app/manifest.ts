import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_CONFIG.APP_NAME} — Pick · Vote · Host`,
    short_name: APP_CONFIG.APP_NAME,
    description: APP_CONFIG.TAGLINE,
    start_url: "/",
    display: "standalone",
    background_color: "#07090f",
    theme_color: "#4f46e5",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
