import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LandingHero } from "@/components/LandingHero";

const FEATURES = [
  {
    title: "Rak sesuai hewanmu",
    body: "Mochi si kucing lihat rak kucing, Bruno si anjing lihat rak anjing. Langsung ke yang dia butuh.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    title: "Ambil sekalian grooming",
    body: "Belanja sebelum jadwal grooming, ambil di toko waktu kamu datang. Tanpa ongkir.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
      </svg>
    ),
  },
  {
    title: "Booking tanpa chat",
    body: "Lihat jam yang masih kosong untuk grooming, daycare, atau dokter hewan, lalu kunci jadwalnya.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 7h11v8H3zM14 10h4l3 3v2h-7" />
        <circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" />
      </svg>
    ),
  },
  {
    title: "Pet Passport",
    body: "Vaksin, obat kutu, dan obat cacing tercatat rapi. Status vaksinnya ikut terlihat toko saat booking.",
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
    title: "Kenalkan hewanmu",
    body: "Nama, jenis, ras, dan umur. Punya lebih dari satu? Tambahkan semuanya di satu akun.",
  },
  {
    n: "02",
    title: "Booking jadwalnya",
    body: "Pilih layanan dan jam yang masih kosong. Bayar di tempat atau online.",
  },
  {
    n: "03",
    title: "Belanja, lalu ambil atau kirim",
    body: "Ambil sekalian waktu datang tanpa ongkir, atau kirim pakai JNE, SiCepat, atau GoSend.",
  },
];

export default function LandingPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      {/* top nav */}
      <nav className="flex items-center gap-3 py-2 sm:gap-6">
        <Logo />
        <div className="ml-2 hidden items-center gap-5 text-sm font-medium text-ink-700 md:flex">
          <Link href="/products" className="hover:text-ink">Belanja</Link>
          <Link href="/services" className="hover:text-ink">Layanan</Link>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/signin" className="text-sm font-medium">
            Masuk
          </Link>
          <Link href="/signup" className="btn-dark btn-sm">
            Daftar gratis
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
            Dari daftar sampai anabul wangi, tiga langkah.
          </h2>
          <p className="mt-4 max-w-sm text-ink-500">
            Isi profil hewanmu sekali. Profil itu yang dipakai untuk belanja, booking, dan
            Pet Passport, jadi kamu tidak perlu mengetik ulang.
          </p>
          <Link href="/signup" className="btn-dark mt-7">
            Buat akun gratis →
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
            Anabul senang,
            <br />
            kamu nggak repot.
          </h2>
          <p className="mt-3 text-sm text-white/60">
            Satu akun gratis untuk semua hewanmu: belanja, booking, dan Pet Passport.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <Link href="/signup" className="btn-primary w-full">
            Buat akun gratis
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
