import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Open Finance Tests",
  description: "Plataforma de gestão, execução e validação de testes Open Finance"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
