import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F5F5F7",
        surface: "#FFFFFF",
        ink: "#1D1D1F",
        "ink-secondary": "#6E6E73",
        border: "#E5E5EA",
        accent: "#0A4DA2",
        "accent-hover": "#083C7F",
        success: "#2E7D5B",
        "success-bg": "#EBF5F0",
        focus: "#B26A00",
        "focus-bg": "#FDF4E7",
        "info-bg": "#EDF4FC",
        apple: {
          bg: "#F5F5F7",
          surface: "#FFFFFF",
          text: "#1D1D1F",
          secondary: "#6E6E73",
          border: "#E5E5EA",
          primary: "#0A4DA2",
          primaryHover: "#083C7F",
          success: "#2E7D5B",
          successBg: "#EBF5F0",
          focus: "#B26A00",
          focusBg: "#FDF4E7",
          infoBg: "#EDF4FC",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Display"',
          '"SF Pro Text"',
          "system-ui",
          "sans-serif",
        ],
      },
      boxShadow: {
        apple: "0 4px 24px rgba(0, 0, 0, 0.04)",
        "apple-hover": "0 8px 32px rgba(10, 77, 162, 0.07)",
      },
    },
  },
  plugins: [],
};

export default config;
