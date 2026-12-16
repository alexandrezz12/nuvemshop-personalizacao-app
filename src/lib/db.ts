import fs from "fs";
import path from "path";

export type FieldType = "text" | "number" | "select" | "symbols";

export interface CustomFieldConfig {
  id: string;
  label: string;
  placeholder: string;
  type: FieldType;
  maxLength?: number;
  required: boolean;
  helperText?: string;
  options?: string[]; // Para tipo "select" (ex: Fontes) ou "symbols" (ex: ❤️, ∞, ★)
  uppercaseOnly?: boolean;
}

export interface VariantOptionConfig {
  id: string;
  label: string; // Ex: "Não, quero lisa", "Personalização Pequena", "Personalização Grande"
  extraPrice: number; // Ex: 0, 30.00, 50.00
  opensFields: boolean; // Se true, abre os campos de personalização ao selecionar esta opção
}

export interface CustomizationRule {
  id: string;
  storeId: string;
  name: string;
  active: boolean;
  // Onde a variante vai aparecer: todos os produtos, produtos específicos ou categorias específicas
  targetType: "all" | "products" | "categories";
  targetProductIds: string[];
  targetProductNames: string[];
  targetCategoryIds: string[];
  targetCategoryNames: string[];
  // Configuração da pergunta da variante que aparece para o cliente
  variantQuestionLabel: string; // Ex: "Deseja fazer gravação?" ou "Personalizar Camiseta?"
  // Múltiplas opções de variante com valores individuais (Ex: Sem estampa R$ 0, Pequena +R$ 30, Grande +R$ 50)
  variantOptions?: VariantOptionConfig[];
  // Campos legados mantidos para retrocompatibilidade
  optionYesLabel: string; // Ex: "Sim, quero personalizar"
  optionNoLabel: string; // Ex: "Não, sem personalização"
  extraPrice: number; // Ex: 25.00
  syncVariantToNuvemshop: boolean; // Se true, cria/sincroniza as variantes com preço extra no produto Nuvemshop
  // Preview visual ao vivo para o cliente
  showLivePreview: boolean;
  previewStyle: "jersey" | "ring" | "minimal";
  // Campos que abrem quando o cliente seleciona uma opção com opensFields=true
  fields: CustomFieldConfig[];
  createdAt: string;
  updatedAt: string;
}

export function getRuleVariantOptions(rule: CustomizationRule): VariantOptionConfig[] {
  if (Array.isArray(rule.variantOptions) && rule.variantOptions.length > 0) {
    return rule.variantOptions.map((opt, idx) => ({
      id: opt.id || `opt-${idx}`,
      label: opt.label || (opt.opensFields ? "Sim" : "Não"),
      extraPrice: Number(opt.extraPrice || 0),
      opensFields: Boolean(opt.opensFields),
    }));
  }

  return [
    {
      id: "opt-no",
      label: rule.optionNoLabel || "Não",
      extraPrice: 0,
      opensFields: false,
    },
    {
      id: "opt-yes",
      label: rule.optionYesLabel || "Sim",
      extraPrice: Number(rule.extraPrice || 0),
      opensFields: true,
    },
  ];
}

export interface StoreSession {
  storeId: string;
  accessToken: string;
  storeName: string;
  storeUrl?: string;
  scriptId?: number;
  connectedAt: string;
}

export interface OrderCustomizationRecord {
  id: string;
  storeId: string;
  cartId?: string;
  orderId?: string;
  orderNumber?: string;
  customerName?: string;
  productId: string;
  productName: string;
  variantSelected: string;
  ruleId: string;
  ruleName: string;
  extraPrice: number;
  values: Record<string, string>; // { "Nome nas Costas": "GABIGOL", "Número": "10" }
  syncedToOrderNote: boolean;
  createdAt: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  categoryIds: string[];
  categoryNames: string[];
  image?: string;
  variantsCount?: number;
}

export interface CategoryItem {
  id: string;
  name: string;
}

export interface DatabaseSchema {
  stores: Record<string, StoreSession>;
  rules: CustomizationRule[];
  orders: OrderCustomizationRecord[];
  catalogProducts: CatalogItem[];
  catalogCategories: CategoryItem[];
}

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join("/tmp", "personalizapro-data")
  : path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const DEFAULT_DB: DatabaseSchema = {
  stores: {
    "demo-store": {
      storeId: "demo-store",
      accessToken: "",
      storeName: "Loja Demonstração (Pronta para Conectar Nuvemshop)",
      storeUrl: "https://minhaloja.lojavirtualnuvem.com.br",
      connectedAt: new Date().toISOString(),
    },
  },
  catalogCategories: [
    { id: "cat-camisetas", name: "Camisetas de Time" },
    { id: "cat-aliancas", name: "Alianças e Joias" },
    { id: "cat-presentes", name: "Presentes Personalizados" },
  ],
  catalogProducts: [
    {
      id: "prod-101",
      name: "Camisa Oficial Seleção 2026 - Torcedor",
      price: 249.9,
      categoryIds: ["cat-camisetas"],
      categoryNames: ["Camisetas de Time"],
      variantsCount: 4,
    },
    {
      id: "prod-102",
      name: "Camisa Retrô Clássica 1994",
      price: 199.9,
      categoryIds: ["cat-camisetas"],
      categoryNames: ["Camisetas de Time"],
      variantsCount: 3,
    },
    {
      id: "prod-201",
      name: "Par de Alianças Ouro 18k Anatômica 4mm",
      price: 1890.0,
      categoryIds: ["cat-aliancas"],
      categoryNames: ["Alianças e Joias"],
      variantsCount: 12,
    },
    {
      id: "prod-202",
      name: "Aliança Prata 950 Compromisso Chanfrada",
      price: 289.9,
      categoryIds: ["cat-aliancas"],
      categoryNames: ["Alianças e Joias"],
      variantsCount: 10,
    },
  ],
  rules: [
    {
      id: "rule-camiseta-time",
      storeId: "demo-store",
      name: "Estampa Nas Costas (Camisetas de Time)",
      active: true,
      targetType: "categories",
      targetProductIds: ["prod-101", "prod-102"],
      targetProductNames: ["Camisa Oficial Seleção 2026 - Torcedor", "Camisa Retrô Clássica 1994"],
      targetCategoryIds: ["cat-camisetas", "38852539"],
      targetCategoryNames: ["Camisetas de Time", "CAMISETA DE TIME"],
      variantQuestionLabel: "Deseja personalizar sua camiseta?",
      variantOptions: [
        {
          id: "opt-camisa-nao",
          label: "Não, quero lisa (sem estampa)",
          extraPrice: 0,
          opensFields: false,
        },
        {
          id: "opt-camisa-pequena",
          label: "Personalização Pequena",
          extraPrice: 30.0,
          opensFields: true,
        },
        {
          id: "opt-camisa-grande",
          label: "Personalização Grande",
          extraPrice: 50.0,
          opensFields: true,
        },
      ],
      optionYesLabel: "Personalização Pequena",
      optionNoLabel: "Não, quero lisa (sem estampa)",
      extraPrice: 30.0,
      syncVariantToNuvemshop: true,
      showLivePreview: true,
      previewStyle: "jersey",
      fields: [
        {
          id: "f-nome-costas",
          label: "Nome ou Frase nas Costas",
          placeholder: "Ex: RONALDO ou CAMPEÃO",
          type: "text",
          maxLength: 14,
          required: true,
          uppercaseOnly: true,
          helperText: "Máximo de 14 letras (estampado em caixa alta oficial)",
        },
        {
          id: "f-numero-costas",
          label: "Número da Camisa",
          placeholder: "Ex: 10",
          type: "number",
          maxLength: 2,
          required: true,
          helperText: "Até 2 dígitos (0 a 99)",
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rule-gravacao-alianca",
      storeId: "8509530",
      name: "Gravação Interna em Alianças",
      active: true,
      targetType: "categories",
      targetProductIds: [
        "prod-201",
        "prod-202",
        "381263327",
        "381269252",
        "381269722",
        "381286989",
        "381291539",
        "381293054",
        "381293476",
        "381294135",
        "381299126",
        "381299406",
        "381299753",
        "381300076",
        "381300401",
        "381300591",
        "381301102",
        "381301336",
        "381301533",
        "381301828",
        "381305308",
        "381305824",
        "381306178",
        "381306437",
        "381307045",
        "381307258",
        "381307522",
        "381307777",
        "381308513",
        "381308728",
        "381308940",
        "381309113",
        "381309567",
        "381309836",
        "381310160",
        "381310406",
        "381310752",
        "381373745",
        "381375278",
        "383789528",
        "383793041",
        "383795982",
        "383797750",
        "383806771",
        "383809356",
      ],
      targetProductNames: ["Trio Entrelaços 4mm", "Alianças em Prata 950 e Ouro 18k"],
      targetCategoryIds: ["cat-aliancas", "42115750", "42126657"],
      targetCategoryNames: ["Alianças em Prata 950", "Alianças Ouro 18K"],
      variantQuestionLabel: "Deseja fazer gravação nas alianças?",
      variantOptions: [
        {
          id: "opt-alianca-nao",
          label: "Não, enviar sem gravação",
          extraPrice: 0,
          opensFields: false,
        },
        {
          id: "opt-alianca-sim",
          label: "Sim, gravar nomes/data",
          extraPrice: 25.0,
          opensFields: true,
        },
      ],
      optionYesLabel: "Sim, gravar nomes/data",
      optionNoLabel: "Não, enviar sem gravação",
      extraPrice: 25.0,
      syncVariantToNuvemshop: true,
      showLivePreview: true,
      previewStyle: "ring",
      fields: [
        {
          id: "f-alianca-1",
          label: "Gravação da Aliança 1",
          placeholder: "Ex: Ana ❤️ 12/06/2026",
          type: "text",
          maxLength: 22,
          required: true,
          uppercaseOnly: false,
          helperText: "Até 22 caracteres (clique nos símbolos abaixo para inserir)",
        },
        {
          id: "f-alianca-2",
          label: "Gravação da Aliança 2 (Opcional se for unitária)",
          placeholder: "Ex: Lucas ❤️ 12/06/2026",
          type: "text",
          maxLength: 22,
          required: false,
          uppercaseOnly: false,
          helperText: "Deixe em branco caso esteja comprando apenas 1 unidade",
        },
        {
          id: "f-simbolos",
          label: "Adicionar Símbolo Especial na Gravação",
          placeholder: "",
          type: "symbols",
          required: false,
          options: ["❤️", "∞", "★", "💍", "&", "✝"],
          helperText: "Clique em um símbolo para inseri-lo no texto da aliança",
        },
        {
          id: "f-fonte-alianca",
          label: "Fonte da Gravação a Laser",
          placeholder: "Selecione a fonte",
          type: "select",
          required: true,
          options: ["Cursiva Romântica (Clássica)", "Serifada Elegante", "Moderna Minimalista"],
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ],
  orders: [
    {
      id: "ord-demo-1",
      storeId: "demo-store",
      orderId: "149201",
      orderNumber: "#1042",
      customerName: "Marcos Oliveira",
      productId: "prod-101",
      productName: "Camisa Oficial Seleção 2026 - Torcedor (Tam: G)",
      variantSelected: "Sim, quero personalizar (+ R$ 35,00)",
      ruleId: "rule-camiseta-time",
      ruleName: "Estampa Nas Costas (Camisetas de Time)",
      extraPrice: 35.0,
      values: {
        "Nome ou Frase nas Costas": "MARCOS JR",
        "Número da Camisa": "10",
      },
      syncedToOrderNote: true,
      createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    },
    {
      id: "ord-demo-2",
      storeId: "demo-store",
      orderId: "149205",
      orderNumber: "#1043",
      customerName: "Juliana & Pedro",
      productId: "prod-201",
      productName: "Par de Alianças Ouro 18k Anatômica 4mm (Aro 16 e 21)",
      variantSelected: "Sim, gravar nomes/data (+ R$ 25,00)",
      ruleId: "rule-gravacao-alianca",
      ruleName: "Gravação Interna em Alianças",
      extraPrice: 25.0,
      values: {
        "Gravação da Aliança 1": "Pedro ❤️ 26/11/26",
        "Gravação da Aliança 2 (Opcional se for unitária)": "Juliana ❤️ 26/11/26",
        "Fonte da Gravação a Laser": "Cursiva Romântica (Clássica)",
      },
      syncedToOrderNote: true,
      createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    },
  ],
};

export function getDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), "utf-8");
      return DEFAULT_DB;
    }
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw) as DatabaseSchema;
    return {
      ...DEFAULT_DB,
      ...parsed,
    };
  } catch {
    return DEFAULT_DB;
  }
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf-8");
}

