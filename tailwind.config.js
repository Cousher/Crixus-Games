// tailwind.config.js
module.exports = {
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],

  theme: {
    extend: {
      fontFamily: {
        display: ['"Cinzel"', "Georgia", "serif"],
        sans: ['"Montserrat"', "system-ui", "-apple-system", "sans-serif"],
      },
      animation: {
        "spin-fast": "spin-fast 5s linear infinite",
        "spin-slow": "spin-slow 2s linear infinite",
      },
      keyframes: {
        "spin-fast": {
          "0%": { transform: "rotateY(0deg)" },
          "100%": { transform: "rotateY(360deg)" },
        },
        "spin-slow": {
          "0%": { transform: "rotateY(0deg)" },
          "100%": { transform: "rotateY(60deg)" },
        },
      },
      colors: {
        // Legacy aliases preserved for backward compatibility
        primary: "#0b0907",
        "primary-light": "#1a150e",
        secondary: "#d4af37",
        "secondary-light": "#e0b341",
        unique: "#FFCC00",
        // Canonical Imperial Colosseum Design Tokens
        obsidian: {
          950: "#0b0907",
          900: "#110d09",
          850: "#14100b",
          800: "#1a140d",
          700: "#241c12",
        },
        bronze: {
          800: "#2e2418",
          700: "#3e301d",
          600: "#5c4523",
        },
        gold: {
          100: "#fff7d6",
          200: "#ffe9a8",
          300: "#ffd966",
          400: "#e6c34d",
          500: "#d4af37",
          600: "#b8901f",
          700: "#7c5810",
        },
        parchment: {
          100: "#f5ead4",
          200: "#d8ccb2",
          300: "#c8bba0",
          400: "#b9a77a",
          500: "#9b8d6f",
        },
        crimson: {
          500: "#dc2626",
          600: "#b91c1c",
          700: "#8f1818",
          950: "#2b090c",
        },
      },
    },
  },
  plugins: [],
};
