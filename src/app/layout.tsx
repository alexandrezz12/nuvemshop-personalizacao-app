import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PersonalizaPro | App Nuvemshop (ID 23812)",
  description:
    "Personalização condicional de variantes (Camisetas de Time, Gravação de Alianças e Produtos Sob Medida) com acréscimo de valor para Nuvemshop.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

