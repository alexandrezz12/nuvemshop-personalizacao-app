import { NextRequest, NextResponse } from "next/server";
import { getDb, saveDb } from "@/lib/db";
import {
  registerStoreScriptAndWebhooks,
  syncPriceVariantsToNuvemshopProduct,
  syncStoreCatalog,
} from "@/lib/nuvemshop";

/**
 * Permite ao lojista conectar manualmente um Access Token + Store ID de teste ou
 * sincronizar produtos/categorias e variantes de preço com a Nuvemshop
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const db = getDb();

    if (body.action === "disconnect_store") {
      const targetStoreId = body.storeId;
      if (targetStoreId && db.stores[targetStoreId]) {
        delete db.stores[targetStoreId];
      } else {
        // Remove todas as lojas conectadas (exceto a demo-store)
        for (const k of Object.keys(db.stores)) {
          if (k !== "demo-store") {
            delete db.stores[k];
          }
        }
      }
      saveDb(db);
      return NextResponse.json({
        success: true,
        message: "Loja desconectada com sucesso! Agora você pode reinstalar.",
      });
    }

    if (body.action === "manual_connect") {
      const { storeId, accessToken, storeName } = body;
      if (!storeId || !accessToken) {
        return NextResponse.json(
          { error: "Informe o Store ID e o Access Token da loja Nuvemshop." },
          { status: 400 }
        );
      }

      const catalog = await syncStoreCatalog(String(storeId), String(accessToken));
      const { scriptId } = await registerStoreScriptAndWebhooks(
        String(storeId),
        String(accessToken)
      );

      db.stores[String(storeId)] = {
        storeId: String(storeId),
        accessToken: String(accessToken),
        storeName: storeName || `Loja Nuvemshop #${storeId}`,
        scriptId,
        connectedAt: new Date().toISOString(),
      };

      if (catalog.products.length > 0) db.catalogProducts = catalog.products;
      if (catalog.categories.length > 0) db.catalogCategories = catalog.categories;

      saveDb(db);

      return NextResponse.json({
        success: true,
        message: "Loja conectada e catálogo sincronizado com sucesso!",
        productsCount: catalog.products.length,
        categoriesCount: catalog.categories.length,
      });
    }

    if (body.action === "sync_catalog") {
      const store = Object.values(db.stores).find((s) => s.accessToken);
      if (!store) {
        return NextResponse.json(
          {
            error:
              "Nenhuma loja com token ativo. Conecte via OAuth ou insira um token de teste.",
          },
          { status: 400 }
        );
      }

      const catalog = await syncStoreCatalog(store.storeId, store.accessToken);
      if (catalog.products.length > 0) db.catalogProducts = catalog.products;
      if (catalog.categories.length > 0) db.catalogCategories = catalog.categories;
      saveDb(db);

      return NextResponse.json({
        success: true,
        productsCount: catalog.products.length,
        categoriesCount: catalog.categories.length,
      });
    }

    if (body.action === "sync_rule_variants") {
      const { ruleId } = body;
      const rule = db.rules.find((r) => r.id === ruleId);
      const store = Object.values(db.stores).find((s) => s.accessToken);

      if (!rule) {
        return NextResponse.json({ error: "Regra não encontrada" }, { status: 404 });
      }
      if (!store) {
        return NextResponse.json(
          {
            error:
              "Conecte a loja via OAuth primeiro para criar as variantes diretamente nos produtos da Nuvemshop.",
          },
          { status: 400 }
        );
      }

      const results = [];
      for (const productId of rule.targetProductIds) {
        const res = await syncPriceVariantsToNuvemshopProduct(
          store.storeId,
          store.accessToken,
          productId,
          rule
        );
        results.push({ productId, ...res });
      }

      return NextResponse.json({ success: true, results });
    }

    return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erro na sincronização com a Nuvemshop" },
      { status: 500 }
    );
  }
}

