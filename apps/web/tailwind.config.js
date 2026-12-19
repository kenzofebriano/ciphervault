/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#0A0A0C",
          900: "#0D0D10",
          800: "#111114",
          700: "#17171B",
          600: "#24242A",
        },
        champagne: {
          DEFAULT: "#DFC496",
          soft: "rgba(223, 196, 150, 0.08)",
        },
        pearl: {
          DEFAULT: "#F4F4F5",
          ink: "#0A0A0C",
        },
      },
      fontFamily: {
        serif: ["Instrument Serif", "Georgia", "Times New Roman", "serif"],
        sans: ["Plus Jakarta Sans", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      transitionTimingFunction: {
        quart: "cubic-bezier(0.25, 1, 0.5, 1)",
      },
      animation: {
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
