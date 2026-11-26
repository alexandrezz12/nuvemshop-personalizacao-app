import { NextRequest, NextResponse } from "next/server";
import { CustomizationRule, getDb, saveDb } from "@/lib/db";
import { syncPriceVariantsToNuvemshopProduct } from "@/lib/nuvemshop";

export async function GET() {
  const db = getDb();
  return NextResponse.json({
    rules: db.rules,
    stores: db.stores,
    catalogProducts: db.catalogProducts,
    catalogCategories: db.catalogCategories,
    orders: db.orders,
    appId: process.env.NUVEMSHOP_APP_ID || "23812",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const db = getDb();

    const activeStoreId =
      Object.keys(db.stores).find((id) => id !== "demo-store") || "demo-store";

    const newRule: CustomizationRule = {
      id: body.id || `rule-${Date.now()}`,
      storeId: body.storeId || activeStoreId,
      name: body.name || "Nova Regra de Personalização",
      active: body.active ?? true,
      targetType: body.targetType || "products",
      targetProductIds: body.targetProductIds || [],
      targetProductNames: body.targetProductNames || [],
      targetCategoryIds: body.targetCategoryIds || [],
      targetCategoryNames: body.targetCategoryNames || [],
      variantQuestionLabel:
        body.variantQuestionLabel || "Deseja personalizar este produto?",
      optionYesLabel: body.optionYesLabel || "Sim",
      optionNoLabel: body.optionNoLabel || "Não",
      extraPrice: Number(body.extraPrice || 0),
      syncVariantToNuvemshop: body.syncVariantToNuvemshop ?? true,
      showLivePreview: body.showLivePreview ?? true,
      previewStyle: body.previewStyle || "minimal",
      fields: body.fields || [],
      createdAt: body.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = db.rules.findIndex((r) => r.id === newRule.id);
    if (existingIdx >= 0) {
      db.rules[existingIdx] = newRule;
    } else {
      db.rules.unshift(newRule);
    }

    saveDb(db);

    // Se a loja estiver conectada com token real e syncVariantToNuvemshop estiver ativo, sincroniza as variantes de preço
    const store = db.stores[newRule.storeId];
    const syncResults: string[] = [];
    if (
      store &&
      store.accessToken &&
      newRule.syncVariantToNuvemshop &&
      newRule.targetProductIds.length > 0
    ) {
      for (const prodId of newRule.targetProductIds) {
        try {
          const res = await syncPriceVariantsToNuvemshopProduct(
            store.storeId,
            store.accessToken,
            prodId,
            newRule
          );
          syncResults.push(`Produto #${prodId}: ${res.reason}`);
        } catch (err: any) {
          syncResults.push(`Produto #${prodId}: ${err.message}`);
        }
      }
    }

    return NextResponse.json({
      success: true,
      rule: newRule,
      syncResults,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Erro ao salvar regra" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório" }, { status: 400 });
  }
  const db = getDb();
  db.rules = db.rules.filter((r) => r.id !== id);
  saveDb(db);
  return NextResponse.json({ success: true });
}

