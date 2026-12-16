import {
  CatalogItem,
  CategoryItem,
  CustomizationRule,
  getRuleVariantOptions,
  VariantOptionConfig,
} from "./db";

const NUVEMSHOP_AUTH_URL = "https://www.tiendanube.com/apps/authorize/token";
const NUVEMSHOP_API_BASE = "https://api.nuvemshop.com.br/v1";

export function getAppCredentials(originOverride?: string) {
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : undefined;

  return {
    appId: process.env.NUVEMSHOP_APP_ID || "23812",
    clientSecret:
      process.env.NUVEMSHOP_CLIENT_SECRET ||
      "d4eb2d1a105e6c0400d947dbc9ac04882693fdc28e3ada3c",
    userAgent:
      process.env.NUVEMSHOP_USER_AGENT ||
      "PersonalizaPro App (23812 - suporte@personalizapro.com.br)",
    appUrl:
      originOverride ||
      process.env.NEXT_PUBLIC_APP_URL ||
      vercelUrl ||
      "http://localhost:3000",
  };
}

export function getInstallUrl(): string {
  const { appId } = getAppCredentials();
  return `https://www.nuvemshop.com.br/apps/${appId}/authorize`;
}

/**
 * Troca o `code` enviado pela Nuvemshop no Callback OAuth pelo `access_token` permanente da loja
 */
export async function exchangeCodeForToken(code: string): Promise<{
  access_token: string;
  token_type: string;
  scope: string;
  user_id: number;
}> {
  const { appId, clientSecret, userAgent } = getAppCredentials();

  const response = await fetch(NUVEMSHOP_AUTH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": userAgent,
    },
    body: JSON.stringify({
      client_id: appId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erro ao autenticar na Nuvemshop (${response.status}): ${errText}`);
  }

  return response.json();
}

/**
 * Faz chamadas autenticadas para a API da Nuvemshop
 * IMPORTANTE: A Nuvemshop utiliza `Authentication: bearer TOKEN` (e não Authorization)
 */
export async function nuvemshopRequest<T = any>(
  storeId: string | number,
  accessToken: string,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const { userAgent } = getAppCredentials();
  const url = `${NUVEMSHOP_API_BASE}/${storeId}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      Authentication: `bearer ${accessToken}`,
      "User-Agent": userAgent,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Nuvemshop API Error [${response.status} ${endpoint}]: ${text}`);
  }

  return response.json();
}

/**
 * Busca dados básicos da loja conectada
 */
export async function fetchStoreInfo(storeId: string | number, accessToken: string) {
  return nuvemshopRequest(storeId, accessToken, "/store");
}

/**
 * Sincroniza produtos (com paginação completa) e categorias reais da loja Nuvemshop
 */
export async function syncStoreCatalog(
  storeId: string,
  accessToken: string
): Promise<{ products: CatalogItem[]; categories: CategoryItem[] }> {
  const rawCategories = await nuvemshopRequest<any[]>(
    storeId,
    accessToken,
    "/categories?per_page=200"
  ).catch(() => []);

  const rawProducts: any[] = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await nuvemshopRequest<any[]>(
      storeId,
      accessToken,
      `/products?per_page=200&page=${page}`
    ).catch(() => []);
    if (!Array.isArray(batch) || batch.length === 0) break;
    rawProducts.push(...batch);
    if (batch.length < 200) break;
  }

  const categories: CategoryItem[] = (rawCategories || []).map((c: any) => ({
    id: String(c.id),
    name: c.name?.pt || c.name?.es || c.name?.en || "Categoria",
  }));

  const products: CatalogItem[] = rawProducts.map((p: any) => {
    const firstVariant = p.variants?.[0];
    const catIds = (p.categories || []).map((c: any) => String(c.id));
    const catNames = (p.categories || []).map(
      (c: any) => c.name?.pt || c.name?.es || "Categoria"
    );
    return {
      id: String(p.id),
      name: p.name?.pt || p.name?.es || p.name?.en || `Produto #${p.id}`,
      price: firstVariant?.price ? parseFloat(firstVariant.price) : 0,
      categoryIds: catIds,
      categoryNames: catNames,
      image: p.images?.[0]?.src,
      variantsCount: p.variants?.length || 1,
    };
  });

  return { products, categories };
}

/**
 * Busca todos os produtos pertencentes às categorias selecionadas diretamente na API da Nuvemshop
 */
export async function fetchProductsByCategoryIds(
  storeId: string,
  accessToken: string,
  categoryIds: string[]
): Promise<Array<{ id: string; name: string }>> {
  const seen = new Map<string, string>();
  const numericCatIds = categoryIds.filter((id) => /^\d+$/.test(String(id)));

  for (const catId of numericCatIds) {
    for (let page = 1; page <= 3; page++) {
      const batch = await nuvemshopRequest<any[]>(
        storeId,
        accessToken,
        `/products?category_id=${encodeURIComponent(catId)}&per_page=200&page=${page}`
      ).catch(() => []);
      if (!Array.isArray(batch) || batch.length === 0) break;
      for (const p of batch) {
        const pid = String(p.id);
        const pname = p.name?.pt || p.name?.es || p.name?.en || `Produto #${pid}`;
        seen.set(pid, pname);
      }
      if (batch.length < 200) break;
    }
  }

  return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
}

/**
 * Registra o Script do Widget na loja e o Webhook de pedidos criados
 */
export async function registerStoreScriptAndWebhooks(
  storeId: string,
  accessToken: string,
  originOverride?: string
) {
  const { appUrl } = getAppCredentials(originOverride);
  const scriptSrc = `${appUrl}/storefront-widget.js?store_id=${storeId}`;

  let scriptId: number | undefined;

  try {
    const createdScript = await nuvemshopRequest<any>(storeId, accessToken, "/scripts", {
      method: "POST",
      body: JSON.stringify({
        src: scriptSrc,
        event: "onload",
        where: "store",
      }),
    });
    scriptId = createdScript?.id;
  } catch (e) {
    console.warn("Aviso ao registrar script (pode requerer escopo write_scripts ou HTTPS público):", e);
  }

  try {
    await nuvemshopRequest<any>(storeId, accessToken, "/webhooks", {
      method: "POST",
      body: JSON.stringify({
        url: `${appUrl}/api/webhooks/orders`,
        event: "order/created",
      }),
    });
  } catch (e) {
    console.warn("Aviso ao registrar webhook order/created:", e);
  }

  return { scriptId, scriptSrc };
}

function formatOptionValueLabel(opt: VariantOptionConfig): string {
  const extra = Number(opt.extraPrice || 0);
  if (extra > 0) {
    return `${opt.label} (+R$ ${extra.toFixed(2).replace(".", ",")})`;
  }
  return opt.label;
}

/**
 * Sincroniza automaticamente TODAS as opções de variante configuradas na regra
 * (ex: "Não, quero lisa", "Personalização Pequena (+R$ 30,00)", "Personalização Grande (+R$ 50,00)")
 * nos produtos da Nuvemshop.
 *
 * IMPORTANTE (Regra da API Nuvemshop):
 * 1. Se o produto ainda não tem o atributo de personalização:
 *    - Atualiza cada variante existente via `PUT /products/:id/variants/:variantId` com a 1ª opção
 *    - Cria as demais opções via `POST /products/:id/variants` somando `opt.extraPrice` ao price/promotional_price
 *    - Define o título da pergunta via `PUT /products/:id` em `attributes`
 * 2. Se o produto JÁ tem o atributo de personalização (ex: lojista adicionou mais uma opção paga):
 *    - Mantém as variantes existentes e cria apenas as opções novas que ainda não existem no produto!
 */
export async function syncPriceVariantsToNuvemshopProduct(
  storeId: string,
  accessToken: string,
  productId: string,
  rule: CustomizationRule
) {
  const product = await nuvemshopRequest<any>(storeId, accessToken, `/products/${productId}`);
  const attrName = (rule.variantQuestionLabel || "Personalização").slice(0, 50);
  const options = getRuleVariantOptions(rule);

  if (options.length === 0) {
    return { updated: false, reason: "Nenhuma opção de variante configurada na regra." };
  }

  const formattedLabels = options.map((opt) => ({
    opt,
    formatted: formatOptionValueLabel(opt),
  }));

  const existingAttributes: any[] = product.attributes || [];
  const existingVariants: any[] = product.variants || [];

  // Verifica se o produto já possui um atributo de personalização/gravação
  const existingAttrIndex = existingAttributes.findIndex((a) => {
    const val = (a.pt || a.es || "").toLowerCase();
    return (
      val === attrName.toLowerCase() ||
      val.includes("gravação") ||
      val.includes("gravacao") ||
      val.includes("personaliza")
    );
  });

  const alreadyHasAttr = existingAttrIndex >= 0;

  if (existingAttributes.length >= 3 && !alreadyHasAttr) {
    return {
      updated: false,
      reason: "O produto já possui 3 atributos de variante (limite da Nuvemshop).",
    };
  }

  // Caso 1: O produto JÁ tem o atributo de personalização -> adiciona apenas opções novas que faltam
  if (alreadyHasAttr) {
    // Agrupa variantes existentes pelo prefixo dos outros atributos (ex: Tamanho "G")
    const groups = new Map<string, any[]>();
    for (const v of existingVariants) {
      const vals: any[] = Array.isArray(v.values) ? v.values : [];
      const otherVals = vals
        .map((valObj, idx) => (idx === existingAttrIndex ? "__CUST__" : String(valObj?.pt || "")))
        .join("||");
      const list = groups.get(otherVals) || [];
      list.push(v);
      groups.set(otherVals, list);
    }

    let createdNew = 0;

    for (const groupVariants of groups.values()) {
      // Escolhe a variante de menor preço do grupo como referência do preço base (geralmente a opção "Não" R$ 0)
      const baseRef = [...groupVariants].sort(
        (a, b) => parseFloat(a.price || "0") - parseFloat(b.price || "0")
      )[0];
      if (!baseRef) continue;

      const basePrice = parseFloat(baseRef.price || "0");
      const baseCompare = baseRef.compare_at_price
        ? parseFloat(baseRef.compare_at_price)
        : null;
      const basePromo =
        baseRef.promotional_price && parseFloat(baseRef.promotional_price) > 0
          ? parseFloat(baseRef.promotional_price)
          : null;

      for (const { opt, formatted } of formattedLabels) {
        const existsInGroup = groupVariants.some((gv) => {
          const valAtIdx = String(gv.values?.[existingAttrIndex]?.pt || "").toLowerCase();
          return (
            valAtIdx === formatted.toLowerCase() ||
            valAtIdx === opt.label.toLowerCase()
          );
        });

        if (existsInGroup) continue;

        const nextValues = (baseRef.values || []).map((valObj: any, idx: number) =>
          idx === existingAttrIndex ? { pt: formatted } : valObj
        );

        const extra = Number(opt.extraPrice || 0);
        const newVariantPayload: Record<string, any> = {
          price: (basePrice + extra).toFixed(2),
          stock_management: Boolean(baseRef.stock_management),
          stock: baseRef.stock,
          weight: baseRef.weight || "0.100",
          values: nextValues,
        };

        if (baseCompare !== null) {
          newVariantPayload.compare_at_price = (baseCompare + extra).toFixed(2);
        }
        if (basePromo !== null) {
          newVariantPayload.promotional_price = (basePromo + extra).toFixed(2);
        }

        await nuvemshopRequest(storeId, accessToken, `/products/${productId}/variants`, {
          method: "POST",
          body: JSON.stringify(newVariantPayload),
        });
        createdNew++;
      }
    }

    // Atualiza o nome da pergunta no atributo caso tenha sido alterado
    const updatedAttributes = existingAttributes.map((a, idx) =>
      idx === existingAttrIndex ? { pt: attrName } : a
    );
    await nuvemshopRequest(storeId, accessToken, `/products/${productId}`, {
      method: "PUT",
      body: JSON.stringify({ attributes: updatedAttributes }),
    });

    return {
      updated: true,
      reason:
        createdNew > 0
          ? `${createdNew} nova(s) variante(s) com valor sincronizada(s) na Nuvemshop!`
          : "Todas as opções de variante já estão sincronizadas neste produto.",
    };
  }

  // Caso 2: Produto ainda não tem o atributo de personalização -> cria todas as opções a partir das variantes base
  const firstOption = formattedLabels[0];
  const remainingOptions = formattedLabels.slice(1);

  for (const v of existingVariants) {
    const currentValues: any[] = Array.isArray(v.values) ? [...v.values] : [];
    const prefixValues = currentValues.slice(0, existingAttributes.length);
    const basePrice = parseFloat(v.price || "0");
    const baseCompare = v.compare_at_price ? parseFloat(v.compare_at_price) : null;
    const basePromo =
      v.promotional_price && parseFloat(v.promotional_price) > 0
        ? parseFloat(v.promotional_price)
        : null;

    // 1. Atualiza a variante original com a 1ª opção (geralmente "Não" com acréscimo 0)
    const firstExtra = Number(firstOption.opt.extraPrice || 0);
    const putPayload: Record<string, any> = {
      values: [...prefixValues, { pt: firstOption.formatted }],
    };
    if (firstExtra > 0) {
      putPayload.price = (basePrice + firstExtra).toFixed(2);
      if (baseCompare !== null) {
        putPayload.compare_at_price = (baseCompare + firstExtra).toFixed(2);
      }
      if (basePromo !== null) {
        putPayload.promotional_price = (basePromo + firstExtra).toFixed(2);
      }
    }

    await nuvemshopRequest(
      storeId,
      accessToken,
      `/products/${productId}/variants/${v.id}`,
      {
        method: "PUT",
        body: JSON.stringify(putPayload),
      }
    );

    // 2. Cria uma variante para cada uma das demais opções (ex: Pequena +R$ 30, Grande +R$ 50)
    for (const { opt, formatted } of remainingOptions) {
      const extra = Number(opt.extraPrice || 0);
      const newVariantPayload: Record<string, any> = {
        price: (basePrice + extra).toFixed(2),
        stock_management: Boolean(v.stock_management),
        stock: v.stock,
        weight: v.weight || "0.100",
        values: [...prefixValues, { pt: formatted }],
      };

      if (baseCompare !== null) {
        newVariantPayload.compare_at_price = (baseCompare + extra).toFixed(2);
      }

      if (basePromo !== null) {
        newVariantPayload.promotional_price = (basePromo + extra).toFixed(2);
      }

      await nuvemshopRequest(storeId, accessToken, `/products/${productId}/variants`, {
        method: "POST",
        body: JSON.stringify(newVariantPayload),
      });
    }
  }

  // 3. Atualiza o nome do atributo (Ex: "Deseja personalizar sua camiseta?") no produto
  await nuvemshopRequest(storeId, accessToken, `/products/${productId}`, {
    method: "PUT",
    body: JSON.stringify({
      attributes: [...existingAttributes, { pt: attrName }],
    }),
  });

  return {
    updated: true,
    reason: `${options.length} opções de variante sincronizadas com sucesso na Nuvemshop!`,
  };
}

/**
 * Grava os textos de personalização diretamente nas Notas/Observações do Pedido na Nuvemshop
 */
export async function appendCustomizationToOrderNote(
  storeId: string,
  accessToken: string,
  orderId: string | number,
  summaryText: string
) {
  const order = await nuvemshopRequest<any>(storeId, accessToken, `/orders/${orderId}`);
  const currentNote = order.owner_note || "";
  const updatedNote = currentNote
    ? `${currentNote}\n\n${summaryText}`
    : summaryText;

  return nuvemshopRequest(storeId, accessToken, `/orders/${orderId}`, {
    method: "PUT",
    body: JSON.stringify({
      owner_note: updatedNote,
    }),
  });
}

