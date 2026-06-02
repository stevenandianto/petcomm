import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Sampled from the design slides
        brand: {
          DEFAULT: "#3B30F0", // electric blue (hero, CTAs)
          600: "#3326D6",
          700: "#2A1FB0",
          soft: "#E8E6FF", // pale blue chip/badge background
        },
        ink: {
          DEFAULT: "#121212", // near-black text & dark sections
          700: "#2A2A2A",
          500: "#6B6B6B", // muted body
          400: "#9A9A9A",
        },
        cream: {
          DEFAULT: "#F2EFE9", // page background
          card: "#FFFFFF",
          200: "#E9E5DC",
        },
        accent: {
          gold: "#F4C430",
          coral: "#F2683C",
          mint: "#CFE9D8",
          peach: "#FBDFD3",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem",
        "3xl": "2rem",
      },
      boxShadow: {
        card: "0 1px 2px rgba(18,18,18,0.04), 0 8px 24px rgba(18,18,18,0.06)",
        lift: "0 12px 40px rgba(18,18,18,0.10)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.16,1,0.3,1) both",
      },
    },
  },
  plugins: [],
};

export default config;
