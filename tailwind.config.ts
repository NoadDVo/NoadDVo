import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        arctic: {
          background: "rgb(var(--color-bg) / <alpha-value>)",
          canvas: "rgb(var(--color-canvas) / <alpha-value>)",
          surface: "rgb(var(--color-surface) / <alpha-value>)",
          border: "rgb(var(--color-border) / <alpha-value>)",
          ice: "rgb(var(--color-primary) / <alpha-value>)",
          primary: "rgb(var(--color-primary) / <alpha-value>)",
          "primary-hover": "rgb(var(--color-primary-hover) / <alpha-value>)",
          text: "rgb(var(--color-text) / <alpha-value>)",
          muted: "rgb(var(--color-text-muted) / <alpha-value>)",
          raised: "rgb(var(--color-raised) / <alpha-value>)",
          active: "rgb(var(--color-active) / <alpha-value>)",
          "active-text": "rgb(var(--color-active-text) / <alpha-value>)",
          header: "rgb(var(--color-header) / <alpha-value>)",
          "header-text": "rgb(var(--color-header-text) / <alpha-value>)",
          overlay: "rgb(var(--color-overlay) / <alpha-value>)",
          shadow: "rgb(var(--color-shadow) / <alpha-value>)",
          strong: "rgb(var(--color-strong) / <alpha-value>)",
          "strong-text": "rgb(var(--color-strong-text) / <alpha-value>)"
        }
      },
      fontFamily: {
        sans: ["var(--font-ui)"],
        display: ["var(--font-display)"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"]
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-control)",
        // Existing rounded-* classes follow the theme (0 in Retro Paper).
        DEFAULT: "min(var(--radius-control), 8px)",
        sm: "min(var(--radius-control), 4px)",
        md: "min(var(--radius-control), 12px)",
        lg: "min(var(--radius-card), 16px)",
        xl: "var(--radius-card)"
      },
      boxShadow: {
        glass: "0 0 30px rgb(169 216 255 / 0.12)",
        // Retro Paper is flat (thin black rules, no offset shadows).
        "brutal-sm": "none",
        brutal: "none",
        "brutal-lg": "0 18px 40px rgb(var(--color-shadow) / 0.18)"
      },
      backdropBlur: {
        panel: "18px"
      }
    }
  },
  plugins: []
} satisfies Config;
