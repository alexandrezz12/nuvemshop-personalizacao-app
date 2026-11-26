import { NextRequest, NextResponse } from "next/server";
import { getDb, saveDb } from "@/lib/db";
import { appendCustomizationToOrderNote } from "@/lib/nuvemshop";

/**
 * Webhook oficial Nuvemshop: `order/created`
 * Quando um pedido é fechado na Nuvemshop, vincula a personalização salva no carrinho
 * e escreve automaticamente nas Notas do Pedido (`owner_note`) para o lojista produzir a peça!
 */
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const storeId = String(payload.store_id || "");
    const orderId = String(payload.id || "");

    const db = getDb();
    const store = db.stores[storeId];

    // Procura personalizações recentes daquela loja ainda não sincronizadas com nota de pedido
    const pendingCustomizations = db.orders.filter(
      (o) =>
        (o.storeId === storeId || o.storeId === "demo-store") &&
        (!o.orderId || o.orderId === orderId)
    );

    if (store?.accessToken && orderId && pendingCustomizations.length > 0) {
      const lines: string[] = ["=== PERSONALIZAÇÃO DO CLIENTE (PersonalizaPro) ==="];

      for (const item of pendingCustomizations) {
        lines.push(`Produto: ${item.productName}`);
        lines.push(`Opção: ${item.variantSelected}`);
        for (const [label, val] of Object.entries(item.values)) {
          lines.push(`• ${label}: ${val}`);
        }
        lines.push("------------------------------------------------");
        item.orderId = orderId;
        item.syncedToOrderNote = true;
      }

      await appendCustomizationToOrderNote(
        storeId,
        store.accessToken,
        orderId,
        lines.join("\n")
      );
      saveDb(db);
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error("Erro ao processar webhook order/created:", err);
    return NextResponse.json({ received: true, warning: err.message });
  }
}

