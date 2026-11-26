import { CatalogItem, CategoryItem, CustomizationRule } from "./db";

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
 * Sincroniza produtos e categorias reais da loja Nuvemshop
 */
export async function syncStoreCatalog(
  storeId: string,
  accessToken: string
): Promise<{ products: CatalogItem[]; categories: CategoryItem[] }> {
  const [rawCategories, rawProducts] = await Promise.all([
    nuvemshopRequest<any[]>(storeId, accessToken, "/categories?per_page=100").catch(() => []),
    nuvemshopRequest<any[]>(storeId, accessToken, "/products?per_page=100").catch(() => []),
  ]);

  const categories: CategoryItem[] = (rawCategories || []).map((c: any) => ({
    id: String(c.id),
    name: c.name?.pt || c.name?.es || c.name?.en || "Categoria",
  }));

  const products: CatalogItem[] = (rawProducts || []).map((p: any) => {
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

/**
 * Sincroniza automaticamente as variantes "Sem Personalização" e "Com Personalização (+R$ X)"
 * nos produtos da Nuvemshop quando o lojista salva a regra.
 *
 * IMPORTANTE (Regra da API Nuvemshop):
 * 1. Atualiza cada variante existente via `PUT /products/:id/variants/:variantId` com a opção "Não"
 * 2. Cria a variante correspondente via `POST /products/:id/variants` com a opção "Sim (+R$ X)" somando ao price e promotional_price
 * 3. Por último, define o título da pergunta via `PUT /products/:id` em `attributes`
 */
export async function syncPriceVariantsToNuvemshopProduct(
  storeId: string,
  accessToken: string,
  productId: string,
  rule: CustomizationRule
) {
  const product = await nuvemshopRequest<any>(storeId, accessToken, `/products/${productId}`);
  const attrName = (rule.variantQuestionLabel || "Personalização").slice(0, 50);
  const optNo = rule.optionNoLabel || "Não";
  const extra = Number(rule.extraPrice || 0);
  const optYes =
    extra > 0
      ? `${rule.optionYesLabel} (+R$ ${extra.toFixed(2).replace(".", ",")})`
      : rule.optionYesLabel || "Sim";

  const existingAttributes: any[] = product.attributes || [];
  const existingVariants: any[] = product.variants || [];

  // Verifica se já sincronizamos esta variante antes
  const alreadyHasAttr = existingAttributes.some((a) => {
    const val = (a.pt || a.es || "").toLowerCase();
    return (
      val === attrName.toLowerCase() ||
      val.includes("gravação") ||
      val.includes("personaliza")
    );
  });

  const alreadyHasYesVariant = existingVariants.some((v) =>
    (v.values || []).some((valObj: any) =>
      String(valObj.pt || "")
        .toLowerCase()
        .includes(rule.optionYesLabel.toLowerCase())
    )
  );

  if (alreadyHasAttr && alreadyHasYesVariant) {
    return {
      updated: true,
      reason: "Variantes de personalização já estão ativas neste produto.",
    };
  }

  if (existingAttributes.length >= 3 && !alreadyHasAttr) {
    return {
      updated: false,
      reason: "O produto já possui 3 atributos de variante (limite da Nuvemshop).",
    };
  }

  // Filtra apenas as variantes base (para evitar duplicar caso rode novamente)
  const baseVariants = existingVariants.filter(
    (v) =>
      !(v.values || []).some((valObj: any) =>
        String(valObj.pt || "")
          .toLowerCase()
          .includes(rule.optionYesLabel.toLowerCase())
      )
  );

  for (const v of baseVariants) {
    const currentValues: any[] = Array.isArray(v.values) ? [...v.values] : [];
    // Mantém os valores dos atributos anteriores e define o novo atributo
    const prefixValues = currentValues.slice(0, existingAttributes.length);
    const valuesForNo = [...prefixValues, { pt: optNo }];
    const valuesForYes = [...prefixValues, { pt: optYes }];

    // 1. Atualiza a variante original com a opção "Não"
    await nuvemshopRequest(
      storeId,
      accessToken,
      `/products/${productId}/variants/${v.id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          values: valuesForNo,
        }),
      }
    );

    // 2. Cria a nova variante com a opção "Sim (+R$ X)" somando ao preço normal e promocional
    const basePrice = parseFloat(v.price || "0");
    const newPrice = (basePrice + extra).toFixed(2);

    const newVariantPayload: Record<string, any> = {
      price: newPrice,
      stock_management: Boolean(v.stock_management),
      stock: v.stock,
      weight: v.weight || "0.100",
      values: valuesForYes,
    };

    if (v.compare_at_price) {
      newVariantPayload.compare_at_price = (
        parseFloat(v.compare_at_price) + extra
      ).toFixed(2);
    }

    if (v.promotional_price && parseFloat(v.promotional_price) > 0) {
      newVariantPayload.promotional_price = (
        parseFloat(v.promotional_price) + extra
      ).toFixed(2);
    }

    await nuvemshopRequest(storeId, accessToken, `/products/${productId}/variants`, {
      method: "POST",
      body: JSON.stringify(newVariantPayload),
    });
  }

  // 3. Atualiza o nome do atributo (Ex: "Deseja fazer gravação nas alianças?") no produto
  const updatedAttributes = alreadyHasAttr
    ? existingAttributes
    : [...existingAttributes, { pt: attrName }];

  await nuvemshopRequest(storeId, accessToken, `/products/${productId}`, {
    method: "PUT",
    body: JSON.stringify({
      attributes: updatedAttributes,
    }),
  });

  return {
    updated: true,
    reason: "Variantes com acréscimo de valor criadas com sucesso na Nuvemshop!",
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

