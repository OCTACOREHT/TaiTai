import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TaïTaï — Fast Food & Carte Fidélité",
    short_name: "TaïTaï",
    description: "Commandez en ligne et profitez de votre carte fidélité TaïTaï.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#f97316",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/pwa-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Ma Carte Fidélité",
        short_name: "Fidélité",
        description: "Ouvrir ma carte de fidélité TaïTaï",
        url: "/fidelite/carte",
        icons: [{ src: "/icons/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Commander au Menu",
        short_name: "Menu",
        description: "Voir les plats TaïTaï",
        url: "/menu",
        icons: [{ src: "/icons/pwa-192x192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
