export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAFAF7",
        surface: "#FFFFFF",
        line: "#E8E6E0",
        "line-strong": "#D9D6CE",
        ink: {
          DEFAULT: "#1F2422",
          soft: "#4A514D",
          muted: "#7A807C",
        },
        powder: { DEFAULT: "#DCE8F7", deep: "#4F74A6" },
        peach: { DEFAULT: "#F5E5D5", deep: "#B9764A" },
        lavender: { DEFAULT: "#EAE3F5", deep: "#7D6AAE" },
        sage: { DEFAULT: "#DDE9DF", deep: "#5E8A6C" },
        butter: { DEFAULT: "#F3EBCF", deep: "#A68A2E" },
        forest: { DEFAULT: "#263C35", soft: "#3A5850" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ['"Instrument Serif"', "Georgia", "serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(31, 36, 34, 0.04), 0 2px 8px rgba(31, 36, 34, 0.04)",
        lift: "0 2px 4px rgba(31, 36, 34, 0.04), 0 12px 32px rgba(31, 36, 34, 0.08)",
      },
      keyframes: {
        "page-in": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "ring-draw": {
          from: { strokeDashoffset: "100" },
          to: { strokeDashoffset: "22" },
        },
        "bolt-glow": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.72" },
        },
        "node-orbit": {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(1.35)" },
        },
      },
      animation: {
        "page-in": "page-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "ring-draw": "ring-draw 1.2s cubic-bezier(0.22, 1, 0.36, 1) both",
        "bolt-glow": "bolt-glow 3.2s ease-in-out infinite",
        "node-orbit": "node-orbit 3.2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
