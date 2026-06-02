import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PetCommerce — The pet aisle, made just for them",
  description:
    "Vet-curated food, treats, and toys — picked for the pet you have, not just the species. Delivered anywhere in Indonesia.",
  openGraph: {
    title: "PetCommerce",
    description: "The pet aisle, made just for them.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Plus+Jakarta+Sans:wght@400..700&family=JetBrains+Mono:wght@400..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body">{children}</body>
    </html>
  );
}
