import { NextRequest, NextResponse } from "next/server";
import { getDb, saveDb } from "@/lib/db";
import {
  exchangeCodeForToken,
  fetchStoreInfo,
  registerStoreScriptAndWebhooks,
  syncStoreCatalog,
} from "@/lib/nuvemshop";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      new URL("/?auth_error=Codigo+OAuth+nao+informado+pela+Nuvemshop", req.url)
    );
  }

  try {
    // 1. Troca o code pelo access_token usando App ID 23812 e Client Secret
    const tokenData = await exchangeCodeForToken(code);
    const storeId = String(tokenData.user_id);
    const accessToken = tokenData.access_token;

    // 2. Busca informações da loja
    let storeName = `Loja Nuvemshop #${storeId}`;
    let storeUrl = "";
    try {
      const storeInfo = await fetchStoreInfo(storeId, accessToken);
      storeName =
        storeInfo?.name?.pt ||
        storeInfo?.name?.es ||
        storeInfo?.name?.en ||
        storeName;
      storeUrl = storeInfo?.original_domain || storeInfo?.domains?.[0] || "";
    } catch (e) {
      console.warn("Não foi possível obter detalhes extras da loja:", e);
    }

    // 3. Instala automaticamente o Script de Personalização e Webhook de Pedidos usando o domínio atual (Vercel ou Local)
    const currentOrigin = new URL(req.url).origin;
    const { scriptId } = await registerStoreScriptAndWebhooks(
      storeId,
      accessToken,
      currentOrigin
    );

    // 4. Sincroniza produtos e categorias reais da loja
    const catalog = await syncStoreCatalog(storeId, accessToken);

    // 5. Salva no banco de dados
    const db = getDb();
    db.stores[storeId] = {
      storeId,
      accessToken,
      storeName,
      storeUrl,
      scriptId,
      connectedAt: new Date().toISOString(),
    };

    if (catalog.products.length > 0) {
      db.catalogProducts = catalog.products;
    }
    if (catalog.categories.length > 0) {
      db.catalogCategories = catalog.categories;
    }

    // Vincula as regras existentes à loja recém-autenticada
    db.rules = db.rules.map((r) => ({ ...r, storeId }));

    saveDb(db);

    return NextResponse.redirect(
      new URL(`/?store_id=${storeId}&connected=1`, req.url)
    );
  } catch (err: any) {
    console.error("Erro no OAuth Nuvemshop:", err);
    return NextResponse.redirect(
      new URL(
        `/?auth_error=${encodeURIComponent(err.message || "Falha na autenticação OAuth")}`,
        req.url
      )
    );
  }
}

