import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LandingHero } from "@/components/LandingHero";

const FEATURES = [
  {
    title: "Sesuai hewanmu",
    body: "Mochi si kucing lihat rak yang beda dari Bruno si anjing.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    title: "Stok selalu dicek",
    body: "Stok dicek lagi waktu checkout, jadi yang kamu bayar memang ada.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
      </svg>
    ),
  },
  {
    title: "Kurir cepat",
    body: "JNE, SiCepat, GoSend Instan. Estimasi sampainya kelihatan di checkout.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7" />
        <circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" />
      </svg>
    ),
  },
  {
    title: "Bayar aman",
    body: "Pembayaran diproses Midtrans. Status pesanan langsung update.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" />
      </svg>
    ),
  },
];

const STEPS = [
  {
    n: "01",
    title: "Ceritakan soal hewanmu",
    body: "Ras, umur, berat, makanan favorit. Lewati yang belum kamu tahu, nanti kami tanya lagi.",
  },
  {
    n: "02",
    title: "Dapat rak khusus buat dia",
    body: "Makanan, camilan, mainan, dan produk kesehatan sesuai jenis hewannya.",
  },
  {
    n: "03",
    title: "Checkout dan pantau",
    body: "Pilih kurir, bayar, lalu pantau status pesanannya sampai tiba.",
  },
];

export default function LandingPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {/* top nav */}
      <nav className="flex items-center gap-6 py-2">
        <Logo />
        <div className="ml-2 hidden items-center gap-5 text-sm font-medium text-ink-700 md:flex">
          <Link href="/products" className="hover:text-ink">Belanja</Link>
          <Link href="/services" className="hover:text-ink">Layanan</Link>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Link href="/signin" className="text-sm font-medium">
            Masuk
          </Link>
          <Link href="/signup" className="btn-dark btn-sm">
            Mulai →
          </Link>
        </div>
      </nav>

      <LandingHero />

      {/* feature row */}
      <section className="grid gap-4 py-6 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.title} className="card p-5">
            <span className="grid h-10 w-10 place-items-center rounded-sm bg-brand-soft text-brand">
              {f.icon}
            </span>
            <h3 className="mt-4 font-display font-bold">{f.title}</h3>
            <p className="mt-1 text-sm text-ink-500">{f.body}</p>
          </div>
        ))}
      </section>

      {/* how it works */}
      <section className="grid gap-8 py-14 md:grid-cols-2">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-brand">
            Cara kerjanya
          </p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-tight">
            Siapkan rak hewanmu dalam 90 detik.
          </h2>
          <p className="mt-4 max-w-sm text-ink-500">
            Satu profil untuk tiap hewan. Kami pakai ras, umur, dan catatan makannya untuk
            menyusun rak khususnya, lalu menyesuaikan lagi seiring dia tumbuh.
          </p>
          <Link href="/signup" className="btn-dark mt-7">
            Buat akunmu →
          </Link>
        </div>
        <div className="space-y-3">
          {STEPS.map((s, i) => (
            <div
              key={s.n}
              className={`flex items-start gap-4 rounded-md p-5 ${
                i === 0 ? "bg-brand-soft" : "bg-white shadow-card"
              }`}
            >
              <span className="font-display text-2xl font-extrabold text-brand">
                {s.n}
              </span>
              <div>
                <h3 className="font-display font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-500">{s.body}</p>
              </div>
              <svg viewBox="0 0 24 24" className="ml-auto h-5 w-5 shrink-0 text-ink-400" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </div>
          ))}
        </div>
      </section>

      {/* CTA banner */}
      <section className="my-6 grid items-center gap-6 rounded-lg bg-ink p-8 text-white md:grid-cols-2 md:p-12">
        <div>
          <h2 className="font-display text-3xl font-extrabold leading-tight">
            Siapkan rak hewanmu.
            <br />
            Daftar cuma 90 detik.
          </h2>
          <p className="mt-3 text-sm text-white/60">
            Satu akun gratis, hewannya boleh sebanyak apa pun.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <Link href="/signup" className="btn-primary w-full">
            Buat akunmu
          </Link>
          <Link
            href="/signin"
            className="w-full rounded-sm border border-white/20 px-6 py-3.5 text-center font-semibold text-white transition hover:bg-white/10"
          >
            Sudah punya akun? Masuk
          </Link>
        </div>
      </section>

      {/* footer */}
      <footer className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-cream-200 py-8 text-sm text-ink-400 sm:flex-row">
        <Logo size={24} />
        <div className="flex gap-5">
          <span>Tentang</span>
          <span>Karier</span>
          <span>Privasi</span>
          <span>Ketentuan</span>
        </div>
        <span>© 2026 PetCommerce</span>
      </footer>
    </main>
  );
}
