import { NextRequest, NextResponse } from "next/server";
import { getDb, OrderCustomizationRecord, saveDb } from "@/lib/db";

/**
 * GET /api/storefront/config?store_id=...&product_id=...&category_ids=cat1,cat2
 * Chamado pelo script da loja virtual (Storefront) quando o cliente abre a página de um produto.
 * Retorna a regra de personalização que deve aparecer naquele produto ou categoria.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const productId = searchParams.get("product_id") || "";
  const categoryIdsParam = searchParams.get("category_ids") || "";
  const categoryIds = categoryIdsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const db = getDb();
  const activeRules = db.rules.filter((r) => r.active);

  // Encontra a regra aplicável para o produto selecionado ou sua categoria
  const matchingRule = activeRules.find((rule) => {
    if (rule.targetType === "all") return true;
    if (
      rule.targetType === "products" &&
      productId &&
      rule.targetProductIds.includes(String(productId))
    ) {
      return true;
    }
    if (rule.targetType === "categories") {
      if (productId && rule.targetProductIds.includes(String(productId))) {
        return true;
      }
      if (
        categoryIds.length > 0 &&
        categoryIds.some((cId) => rule.targetCategoryIds.includes(String(cId)))
      ) {
        return true;
      }
    }
    return false;
  });

  return NextResponse.json({
    matched: Boolean(matchingRule),
    rule: matchingRule || null,
  });
}

/**
 * POST /api/storefront/config
 * Recebe os textos digitados pelo cliente da loja quando ele clica em "Comprar" com a opção "Sim" selecionada.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const db = getDb();

    const newRecord: OrderCustomizationRecord = {
      id: `cust-${Date.now()}`,
      storeId: body.storeId || "demo-store",
      cartId: body.cartId || undefined,
      orderId: body.orderId || undefined,
      orderNumber: body.orderNumber || `#${Math.floor(1044 + Math.random() * 900)}`,
      customerName: body.customerName || "Cliente da Loja",
      productId: String(body.productId || ""),
      productName: body.productName || "Produto Personalizado",
      variantSelected: body.variantSelected || "Sim",
      ruleId: body.ruleId || "",
      ruleName: body.ruleName || "Personalização",
      extraPrice: Number(body.extraPrice || 0),
      values: body.values || {},
      syncedToOrderNote: Boolean(body.syncedToOrderNote),
      createdAt: new Date().toISOString(),
    };

    db.orders.unshift(newRecord);
    saveDb(db);

    return NextResponse.json({
      success: true,
      customizationId: newRecord.id,
      record: newRecord,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Falha ao registrar personalização" },
      { status: 500 }
    );
  }
}

