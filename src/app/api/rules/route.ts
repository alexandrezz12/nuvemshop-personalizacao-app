import { NextRequest, NextResponse } from "next/server";
import { CustomizationRule, getDb, saveDb, VariantOptionConfig } from "@/lib/db";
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

    // Normaliza as múltiplas opções de variante (ex: Sem personalização, Pequena +R$ 30, Grande +R$ 50)
    const rawOptions: VariantOptionConfig[] =
      Array.isArray(body.variantOptions) && body.variantOptions.length > 0
        ? body.variantOptions.map((o: any, idx: number) => ({
            id: o.id || `opt-${Date.now()}-${idx}`,
            label: String(o.label || "").trim() || (o.opensFields ? "Sim" : "Não"),
            extraPrice: Math.max(0, Number(o.extraPrice || 0)),
            opensFields: Boolean(o.opensFields),
          }))
        : [
            {
              id: "opt-no",
              label: body.optionNoLabel || "Não",
              extraPrice: 0,
              opensFields: false,
            },
            {
              id: "opt-yes",
              label: body.optionYesLabel || "Sim",
              extraPrice: Math.max(0, Number(body.extraPrice || 0)),
              opensFields: true,
            },
          ];

    const firstNoOpt = rawOptions.find((o) => !o.opensFields) || rawOptions[0];
    const firstYesOpt = rawOptions.find((o) => o.opensFields) || rawOptions[rawOptions.length - 1];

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
      variantOptions: rawOptions,
      optionYesLabel: firstYesOpt?.label || body.optionYesLabel || "Sim",
      optionNoLabel: firstNoOpt?.label || body.optionNoLabel || "Não",
      extraPrice: Number(firstYesOpt?.extraPrice ?? body.extraPrice ?? 0),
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

