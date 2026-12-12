import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // PetCommerce design system foundations (confirmed 13 Dec 2026).
        // The legacy names (brand.soft, ink.*, cream.DEFAULT/card/200, accent.*) are
        // kept so existing pages pick up the new palette without class changes.
        brand: {
          DEFAULT: "#7B3FE4", // brand/500: primary button, active tab, links
          50: "#F4EEFF",
          100: "#E8DCFF",
          200: "#D3BEFF",
          300: "#B9A0F0", // decorative only, never text
          400: "#9A6EEB",
          500: "#7B3FE4",
          600: "#6A2FD0", // pressed primary
          700: "#5A24B3",
          800: "#441A88",
          900: "#2D115C",
          soft: "#F4EEFF", // legacy alias of brand/50
        },
        neutral: {
          0: "#FFFFFF",
          25: "#FAF8FC",
          100: "#EFEDF3",
          200: "#D9D4E2",
          400: "#8E879E", // placeholders and disabled only
          600: "#6E6880",
          700: "#4B4559",
          900: "#1E1A2B",
        },
        ink: {
          DEFAULT: "#1E1A2B", // neutral/900
          700: "#4B4559", // neutral/700
          500: "#6E6880", // neutral/600, secondary text
          400: "#6E6880", // neutral/600: kept readable (AA) since it is used for text
        },
        mint: {
          50: "#E3F6EA",
          300: "#9EDDB8",
          700: "#1E6B45",
        },
        cream: {
          DEFAULT: "#FAF8FC", // legacy page background -> neutral/25
          card: "#FFFFFF", // neutral/0
          200: "#D9D4E2", // legacy border -> neutral/200
          50: "#FFF5E1", // pastel cream: promos, Pet Passport card
          300: "#FFD98F", // illustration, star rating
          700: "#7A4E0E", // text on cream/50
        },
        success: "#1B7A47",
        warning: "#9A5B00",
        error: "#C62F2F",
        info: "#2563C9",
        sale: "#C62F2F",
        accent: {
          gold: "#FFD98F", // cream/300
          coral: "#C62F2F", // used for errors and badges -> error red
          mint: "#E3F6EA", // mint/50
          peach: "#FFF5E1", // cream/50
        },
      },
      fontSize: {
        // Design system type scale, [size, line height]. Only the steps in use so far;
        // the full scale is in design/design-system/README.md.
        "body-md": ["14px", "20px"],
        caption: ["12px", "16px"],
        micro: ["10px", "14px"],
        "price-md": ["15px", "20px"],
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        // Design system radius scale (dp = px on web)
        xs: "4px", // badges, discount tags
        sm: "8px", // inputs, thumbnails, stepper
        md: "12px", // product and service cards
        lg: "16px", // banners, Pet Passport card, large tiles
        xl: "24px", // bottom sheets (top corners)
      },
      boxShadow: {
        card: "0 2px 8px rgba(45,17,92,0.08)", // elevation/1
        raised: "0 4px 16px rgba(45,17,92,0.12)", // elevation/2
        lift: "0 8px 24px rgba(45,17,92,0.16)", // elevation/3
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
