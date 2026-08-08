import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { CartProvider } from "@/components/CartProvider";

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
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400..600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body">
        {/* CartProvider sits inside AuthProvider: it watches the signed-in user so
            the next person on this browser does not inherit the previous cart. */}
        <AuthProvider>
          <CartProvider>{children}</CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
