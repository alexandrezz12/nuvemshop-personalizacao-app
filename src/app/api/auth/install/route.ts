import { NextRequest, NextResponse } from "next/server";
import { getInstallUrl } from "@/lib/nuvemshop";

/**
 * Rota de Instalação Direta em 1 Clique:
 * Basta enviar `https://seu-dominio.vercel.app/api/auth/install` para o lojista,
 * ou clicar em "Conectar Loja Nuvemshop (1 Clique)" no painel.
 * O lojista NÃO precisa digitar ID nem Token: a Nuvemshop identifica a loja dele
 * automaticamente e devolve o código OAuth para `/api/auth/callback`.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeDomain = searchParams.get("store") || "";

  // Se o lojista informou o subdomínio da loja (ex: minhaloja.lojavirtualnuvem.com.br),
  // podemos redirecionar direto pelo admin da loja dele ou pelo autorizador central da Nuvemshop
  if (storeDomain) {
    const cleanDomain = storeDomain
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .trim();
    const appId = process.env.NUVEMSHOP_APP_ID || "23812";
    return NextResponse.redirect(
      `https://${cleanDomain}/admin/apps/${appId}/authorize`
    );
  }

  return NextResponse.redirect(getInstallUrl());
}

