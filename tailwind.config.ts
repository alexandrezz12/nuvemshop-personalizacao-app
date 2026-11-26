import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        nuvem: {
          50: "#f0f5ff",
          100: "#e0ebff",
          500: "#0050c8",
          600: "#0042a5",
          700: "#003380",
          900: "#091e42",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;

