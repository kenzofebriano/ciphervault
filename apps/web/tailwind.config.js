/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#05070B",
          900: "#07090E",
          800: "#0D121C",
          700: "#141B29",
          600: "#1E293B",
        },
        vault: {
          emerald: "#10B981",
          cyan: "#06B6D4",
          amber: "#F59E0B",
          crimson: "#EF4444",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "Fira Code", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        "glow-emerald": "0 0 24px -4px rgba(16, 185, 129, 0.28)",
        "glow-cyan": "0 0 24px -4px rgba(6, 182, 212, 0.25)",
        "glow-crimson": "0 0 24px -4px rgba(239, 68, 68, 0.28)",
        "glow-amber": "0 0 24px -4px rgba(245, 158, 11, 0.25)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        shimmer: "shimmer 2.4s linear infinite",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
    },
  },
  plugins: [],
};
