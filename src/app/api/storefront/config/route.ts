import { NextRequest, NextResponse } from "next/server";
import { getDb, OrderCustomizationRecord, saveDb } from "@/lib/db";
import { nuvemshopRequest } from "@/lib/nuvemshop";

const productCategoryCache = new Map<string, { catIds: string[]; expiresAt: number }>();

/**
 * GET /api/storefront/config?store_id=...&product_id=...&category_ids=cat1,cat2&variant_question=...
 * Chamado pelo script da loja virtual (Storefront) quando o cliente abre a página de um produto.
 * Retorna a regra de personalização que deve aparecer naquele produto ou categoria.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get("store_id") || "";
  const productId = searchParams.get("product_id") || "";
  const variantQuestion = (searchParams.get("variant_question") || "").toLowerCase();
  const categoryIdsParam = searchParams.get("category_ids") || "";
  const categoryIds = categoryIdsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const categoryNamesParam = searchParams.get("category_names") || "";
  const categoryNames = categoryNamesParam
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const db = getDb();
  const activeRules = db.rules.filter((r) => r.active);

  const findMatch = (cats: string[]) =>
    activeRules.find((rule) => {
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
          cats.length > 0 &&
          cats.some((cId) => rule.targetCategoryIds.includes(String(cId)))
        ) {
          return true;
        }
        if (
          categoryNames.length > 0 &&
          (rule.targetCategoryNames || []).some((n) =>
            categoryNames.includes(n.trim().toLowerCase())
          )
        ) {
          return true;
        }
      }
      return false;
    });

  let matchingRule = findMatch(categoryIds);

  // Fallback 1: Se ainda não bateu, mas o produto existe na loja conectada, busca as categorias reais do produto na API da Nuvemshop
  if (!matchingRule && productId && /^\d+$/.test(productId)) {
    const store =
      (storeId && db.stores[storeId]?.accessToken ? db.stores[storeId] : null) ||
      Object.values(db.stores).find((s) => s.storeId !== "demo-store" && s.accessToken);

    if (store?.accessToken) {
      const cacheKey = `${store.storeId}:${productId}`;
      const cached = productCategoryCache.get(cacheKey);
      let realCatIds: string[] = [];

      if (cached && cached.expiresAt > Date.now()) {
        realCatIds = cached.catIds;
      } else {
        try {
          const prod = await nuvemshopRequest<any>(
            store.storeId,
            store.accessToken,
            `/products/${productId}`
          );
          realCatIds = (prod?.categories || []).map((c: any) => String(c.id));
          productCategoryCache.set(cacheKey, {
            catIds: realCatIds,
            expiresAt: Date.now() + 1000 * 60 * 5,
          });
        } catch {
          // ignora erro de consulta externa
        }
      }

      if (realCatIds.length > 0) {
        matchingRule = findMatch([...categoryIds, ...realCatIds]);
      }
    }
  }

  // Fallback 2: Se a página do produto já exibe uma variante nativa de personalização/gravação (ex: "Deseja personalizar ?"),
  // casa com a regra ativa correspondente para garantir que os campos de texto sempre abram!
  if (!matchingRule && variantQuestion) {
    if (variantQuestion.includes("grava")) {
      matchingRule = activeRules.find(
        (r) =>
          r.previewStyle === "ring" ||
          r.variantQuestionLabel.toLowerCase().includes("grava")
      );
    } else if (variantQuestion.includes("personaliza")) {
      matchingRule = activeRules.find(
        (r) =>
          r.previewStyle === "jersey" ||
          r.variantQuestionLabel.toLowerCase().includes("personaliza")
      );
    }
  }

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

