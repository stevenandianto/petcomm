import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { CartProvider } from "@/components/CartProvider";

export const metadata: Metadata = {
  title: "PetCommerce — Semua kebutuhan anabul, beres di satu tempat",
  description:
    "Belanja sesuai jenis hewanmu, booking grooming, daycare, atau dokter hewan tanpa chat, dan simpan catatan vaksinnya di Pet Passport.",
  openGraph: {
    title: "PetCommerce",
    description: "Semua kebutuhan anabul, beres di satu tempat.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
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
