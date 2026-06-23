import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172026",
        line: "#D6DDE3",
        panel: "#F8FAFB",
        accent: "#087F8C",
        coral: "#C8553D"
      }
    }
  },
  plugins: []
};

export default config;
