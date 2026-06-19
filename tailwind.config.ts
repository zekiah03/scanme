import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // High-contrast palette tuned for elderly / low-vision finders.
        brand: {
          DEFAULT: "#1d4ed8",
          dark: "#1e3a8a",
          light: "#3b82f6",
        },
        danger: "#b91c1c",
        safe: "#047857",
      },
      fontSize: {
        // Larger base sizing for accessibility on the public scan page.
        "tap": ["1.125rem", { lineHeight: "1.75rem" }],
      },
      minHeight: {
        tap: "3.5rem",
      },
    },
  },
  plugins: [],
};

export default config;
