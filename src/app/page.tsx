"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Plus,
  Trash2,
  Sparkles,
  Shirt,
  Gem,
  ShoppingBag,
  Settings,
  Eye,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  DollarSign,
  Layers,
  Tag,
  FileText,
  Sliders,
} from "lucide-react";
import type {
  CatalogItem,
  CategoryItem,
  CustomFieldConfig,
  CustomizationRule,
  FieldType,
  OrderCustomizationRecord,
  StoreSession,
  VariantOptionConfig,
} from "@/lib/db";

function formatBRL(value: number) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getNormalizedOptions(rule: CustomizationRule | null | undefined): VariantOptionConfig[] {
  if (!rule) return [];
  if (Array.isArray(rule.variantOptions) && rule.variantOptions.length > 0) {
    return rule.variantOptions;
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

function formatRulePriceRange(rule: CustomizationRule): string {
  const opts = getNormalizedOptions(rule);
  const paid = opts.map((o) => Number(o.extraPrice || 0)).filter((p) => p > 0);
  if (paid.length === 0) return "Grátis";
  const min = Math.min(...paid);
  const max = Math.max(...paid);
  if (min === max) return `+ ${formatBRL(min)}`;
  return `+ ${formatBRL(min)} a + ${formatBRL(max)}`;
}

export default function PersonalizaProApp() {
  const [activeTab, setActiveTab] = useState<
    "builder" | "simulator" | "orders" | "integration"
  >("builder");

  const [rules, setRules] = useState<CustomizationRule[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogItem[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<CategoryItem[]>([]);
  const [orders, setOrders] = useState<OrderCustomizationRecord[]>([]);
  const [stores, setStores] = useState<Record<string, StoreSession>>({});
  const [appId, setAppId] = useState<string>("23812");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Regra atualmente selecionada para edição no Construtor
  const [editingRule, setEditingRule] = useState<CustomizationRule | null>(null);

  // Estado do Simulador da Loja Virtual (Visão do Cliente Final)
  const [simProductId, setSimProductId] = useState<string>("prod-101");
  const [simBaseSize, setSimBaseSize] = useState<string>("G");
  const [simSelectedOptionId, setSimSelectedOptionId] = useState<string>("");
  const [simFieldValues, setSimFieldValues] = useState<Record<string, string>>({});
  const [simCustomerName, setSimCustomerName] = useState<string>("Cliente Teste");
  const [simSubmittingOrder, setSimSubmittingOrder] = useState<boolean>(false);
  const [activeTextInputLabel, setActiveTextInputLabel] = useState<string>("");

  // Estado de conexão manual com Token Nuvemshop
  const [manualStoreId, setManualStoreId] = useState<string>("");
  const [manualToken, setManualToken] = useState<string>("");
  const [copiedUrl, setCopiedUrl] = useState<string>("");
  const [currentOrigin, setCurrentOrigin] = useState<string>("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentOrigin(window.location.origin);
    }
  }, []);

  function showNotification(text: string, type: "success" | "error" = "success") {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  }

  async function loadAllData() {
    setLoading(true);
    try {
      const res = await fetch("/api/rules");
      const data = await res.json();
      setRules(data.rules || []);
      setCatalogProducts(data.catalogProducts || []);
      setCatalogCategories(data.catalogCategories || []);
      setOrders(data.orders || []);
      setStores(data.stores || {});
      if (data.appId) setAppId(data.appId);
      if (data.rules?.length > 0 && !editingRule) {
        setEditingRule(data.rules[0]);
      }
    } catch (e: any) {
      showNotification("Erro ao carregar configurações: " + e.message, "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAllData();
  }, []);

  // Produto e Regra ativos no Simulador da Loja
  const currentSimProduct =
    catalogProducts.find((p) => p.id === simProductId) || catalogProducts[0];

  const currentSimRule = rules.find((r) => {
    if (!r.active) return false;
    if (r.targetType === "all") return true;
    if (r.targetType === "products" && currentSimProduct) {
      return r.targetProductIds.includes(currentSimProduct.id);
    }
    if (r.targetType === "categories" && currentSimProduct) {
      return (
        r.targetProductIds.includes(currentSimProduct.id) ||
        currentSimProduct.categoryIds.some((cId) =>
          r.targetCategoryIds.includes(cId)
        )
      );
    }
    return false;
  });

  // Templates prontos para criar em 1 clique
  function applyPresetTemplate(preset: "jersey" | "ring" | "blank") {
    const activeStoreId =
      Object.values(stores).find((s) => s.storeId !== "demo-store" && s.accessToken)
        ?.storeId || "demo-store";
    if (preset === "jersey") {
      setEditingRule({
        id: `rule-${Date.now()}`,
        storeId: activeStoreId,
        name: "Personalização Camiseta de Time (Nome e Número)",
        active: true,
        targetType: "categories",
        targetProductIds: ["prod-101", "prod-102"],
        targetProductNames: [
          "Camisa Oficial Seleção 2026 - Torcedor",
          "Camisa Retrô Clássica 1994",
        ],
        targetCategoryIds: ["cat-camisetas"],
        targetCategoryNames: ["Camisetas de Time"],
        variantQuestionLabel: "Deseja personalizar sua camiseta?",
        variantOptions: [
          {
            id: `opt-${Date.now()}-no`,
            label: "Não, quero lisa (sem estampa)",
            extraPrice: 0,
            opensFields: false,
          },
          {
            id: `opt-${Date.now()}-peq`,
            label: "Personalização Pequena",
            extraPrice: 30.0,
            opensFields: true,
          },
          {
            id: `opt-${Date.now()}-grd`,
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
            id: `f-${Date.now()}-1`,
            label: "Nome ou Frase nas Costas",
            placeholder: "Ex: RONALDO ou HEXA 2026",
            type: "text",
            maxLength: 14,
            required: true,
            uppercaseOnly: true,
            helperText: "Máximo de 14 caracteres (estampado em letras maiúsculas)",
          },
          {
            id: `f-${Date.now()}-2`,
            label: "Número nas Costas",
            placeholder: "Ex: 10",
            type: "number",
            maxLength: 2,
            required: true,
            helperText: "Escolha um número de 0 a 99",
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else if (preset === "ring") {
      setEditingRule({
        id: `rule-${Date.now()}`,
        storeId: activeStoreId,
        name: "Gravação Interna a Laser em Alianças",
        active: true,
        targetType: "categories",
        targetProductIds: ["prod-201", "prod-202"],
        targetProductNames: [
          "Par de Alianças Ouro 18k Anatômica 4mm",
          "Aliança Prata 950 Compromisso Chanfrada",
        ],
        targetCategoryIds: ["cat-aliancas"],
        targetCategoryNames: ["Alianças e Joias"],
        variantQuestionLabel: "Deseja fazer gravação nas alianças?",
        variantOptions: [
          {
            id: `opt-${Date.now()}-no`,
            label: "Não, sem gravação",
            extraPrice: 0,
            opensFields: false,
          },
          {
            id: `opt-${Date.now()}-int`,
            label: "Sim, gravação interna",
            extraPrice: 25.0,
            opensFields: true,
          },
          {
            id: `opt-${Date.now()}-ext`,
            label: "Sim, gravação interna + externa",
            extraPrice: 45.0,
            opensFields: true,
          },
        ],
        optionYesLabel: "Sim, gravação interna",
        optionNoLabel: "Não, sem gravação",
        extraPrice: 25.0,
        syncVariantToNuvemshop: true,
        showLivePreview: true,
        previewStyle: "ring",
        fields: [
          {
            id: `f-${Date.now()}-1`,
            label: "Gravação da Aliança 1",
            placeholder: "Ex: Ana ❤️ 12/06/2026",
            type: "text",
            maxLength: 22,
            required: true,
            uppercaseOnly: false,
            helperText: "Digite o nome e data (até 22 caracteres)",
          },
          {
            id: `f-${Date.now()}-2`,
            label: "Gravação da Aliança 2 (Para Par)",
            placeholder: "Ex: Lucas ❤️ 12/06/2026",
            type: "text",
            maxLength: 22,
            required: false,
            uppercaseOnly: false,
            helperText: "Preencha caso seja o par de alianças",
          },
          {
            id: `f-${Date.now()}-3`,
            label: "Inserir Símbolo na Gravação",
            placeholder: "",
            type: "symbols",
            required: false,
            options: ["❤️", "∞", "★", "💍", "&", "✝"],
            helperText: "Clique em um símbolo para adicionar ao texto",
          },
          {
            id: `f-${Date.now()}-4`,
            label: "Fonte da Gravação",
            placeholder: "Escolha a fonte",
            type: "select",
            required: true,
            options: [
              "Cursiva Romântica (Clássica)",
              "Serifada Elegante",
              "Moderna Minimalista",
            ],
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else {
      setEditingRule({
        id: `rule-${Date.now()}`,
        storeId: activeStoreId,
        name: "Nova Regra de Personalização",
        active: true,
        targetType: "products",
        targetProductIds: [catalogProducts[0]?.id || "prod-101"],
        targetProductNames: [catalogProducts[0]?.name || "Produto"],
        targetCategoryIds: [],
        targetCategoryNames: [],
        variantQuestionLabel: "Deseja personalizar este produto?",
        variantOptions: [
          {
            id: `opt-${Date.now()}-no`,
            label: "Não, sem personalização",
            extraPrice: 0,
            opensFields: false,
          },
          {
            id: `opt-${Date.now()}-p`,
            label: "Personalização Pequena",
            extraPrice: 30.0,
            opensFields: true,
          },
          {
            id: `opt-${Date.now()}-g`,
            label: "Personalização Grande",
            extraPrice: 50.0,
            opensFields: true,
          },
        ],
        optionYesLabel: "Personalização Pequena",
        optionNoLabel: "Não, sem personalização",
        extraPrice: 30.0,
        syncVariantToNuvemshop: true,
        showLivePreview: true,
        previewStyle: "minimal",
        fields: [
          {
            id: `f-${Date.now()}-1`,
            label: "Digite o texto da personalização",
            placeholder: "Escreva aqui...",
            type: "text",
            maxLength: 25,
            required: true,
            uppercaseOnly: false,
            helperText: "Limite de 25 caracteres",
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    showNotification("Template carregado no editor! Personalize e clique em Salvar.");
  }

  async function handleSaveRule() {
    if (!editingRule) return;
    setSaving(true);
    try {
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingRule),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar");

      await loadAllData();
      setEditingRule(data.rule);
      showNotification(
        `Regra "${data.rule.name}" salva com sucesso! Já está disponível no Simulador e no Widget.`
      );
    } catch (e: any) {
      showNotification(e.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRule(ruleId: string) {
    try {
      await fetch(`/api/rules?id=${encodeURIComponent(ruleId)}`, {
        method: "DELETE",
      });
      const remaining = rules.filter((r) => r.id !== ruleId);
      setRules(remaining);
      setEditingRule(remaining[0] || null);
      showNotification("Regra removida com sucesso.");
    } catch (e: any) {
      showNotification("Erro ao remover regra: " + e.message, "error");
    }
  }

  function toggleProductInRule(prod: CatalogItem) {
    if (!editingRule) return;
    const exists = editingRule.targetProductIds.includes(prod.id);
    const nextIds = exists
      ? editingRule.targetProductIds.filter((id) => id !== prod.id)
      : [...editingRule.targetProductIds, prod.id];
    const nextNames = catalogProducts
      .filter((p) => nextIds.includes(p.id))
      .map((p) => p.name);

    setEditingRule({
      ...editingRule,
      targetProductIds: nextIds,
      targetProductNames: nextNames,
    });
  }

  function toggleCategoryInRule(cat: CategoryItem) {
    if (!editingRule) return;
    const exists = editingRule.targetCategoryIds.includes(cat.id);
    const nextCatIds = exists
      ? editingRule.targetCategoryIds.filter((id) => id !== cat.id)
      : [...editingRule.targetCategoryIds, cat.id];
    const nextCatNames = catalogCategories
      .filter((c) => nextCatIds.includes(c.id))
      .map((c) => c.name);

    // Também marca os produtos pertencentes às categorias selecionadas
    const matchingProducts = catalogProducts.filter((p) =>
      p.categoryIds.some((cId) => nextCatIds.includes(cId))
    );

    setEditingRule({
      ...editingRule,
      targetCategoryIds: nextCatIds,
      targetCategoryNames: nextCatNames,
      targetProductIds: matchingProducts.map((p) => p.id),
      targetProductNames: matchingProducts.map((p) => p.name),
    });
  }

  function addVariantOptionToRule() {
    if (!editingRule) return;
    const currentOpts = getNormalizedOptions(editingRule);
    const newOpt: VariantOptionConfig = {
      id: `opt-${Date.now()}`,
      label: `Personalização Especial #${currentOpts.length}`,
      extraPrice: 50.0,
      opensFields: true,
    };
    const nextOpts = [...currentOpts, newOpt];
    setEditingRule({
      ...editingRule,
      variantOptions: nextOpts,
    });
  }

  function updateVariantOptionInRule(
    optId: string,
    patch: Partial<VariantOptionConfig>
  ) {
    if (!editingRule) return;
    const currentOpts = getNormalizedOptions(editingRule);
    const nextOpts = currentOpts.map((o) =>
      o.id === optId ? { ...o, ...patch } : o
    );
    const firstNo = nextOpts.find((o) => !o.opensFields) || nextOpts[0];
    const firstYes = nextOpts.find((o) => o.opensFields) || nextOpts[nextOpts.length - 1];
    setEditingRule({
      ...editingRule,
      variantOptions: nextOpts,
      optionNoLabel: firstNo?.label || editingRule.optionNoLabel,
      optionYesLabel: firstYes?.label || editingRule.optionYesLabel,
      extraPrice: Number(firstYes?.extraPrice ?? editingRule.extraPrice),
    });
  }

  function removeVariantOptionFromRule(optId: string) {
    if (!editingRule) return;
    const currentOpts = getNormalizedOptions(editingRule);
    if (currentOpts.length <= 2) {
      showNotification("A regra precisa ter pelo menos 2 opções de variante.", "error");
      return;
    }
    const nextOpts = currentOpts.filter((o) => o.id !== optId);
    const firstNo = nextOpts.find((o) => !o.opensFields) || nextOpts[0];
    const firstYes = nextOpts.find((o) => o.opensFields) || nextOpts[nextOpts.length - 1];
    setEditingRule({
      ...editingRule,
      variantOptions: nextOpts,
      optionNoLabel: firstNo?.label || editingRule.optionNoLabel,
      optionYesLabel: firstYes?.label || editingRule.optionYesLabel,
      extraPrice: Number(firstYes?.extraPrice ?? editingRule.extraPrice),
    });
  }

  function addFieldToRule() {
    if (!editingRule) return;
    const newField: CustomFieldConfig = {
      id: `f-${Date.now()}`,
      label: "Novo Campo de Texto",
      placeholder: "Digite aqui...",
      type: "text",
      maxLength: 20,
      required: true,
      uppercaseOnly: false,
      helperText: "Máximo de 20 caracteres",
    };
    setEditingRule({
      ...editingRule,
      fields: [...editingRule.fields, newField],
    });
  }

  function updateFieldInRule(fieldId: string, patch: Partial<CustomFieldConfig>) {
    if (!editingRule) return;
    setEditingRule({
      ...editingRule,
      fields: editingRule.fields.map((f) =>
        f.id === fieldId ? { ...f, ...patch } : f
      ),
    });
  }

  function removeFieldFromRule(fieldId: string) {
    if (!editingRule) return;
    setEditingRule({
      ...editingRule,
      fields: editingRule.fields.filter((f) => f.id !== fieldId),
    });
  }

  // Opções ativas no Simulador da Loja Virtual
  const currentSimOptions = getNormalizedOptions(currentSimRule);
  const currentSimSelectedOption =
    currentSimOptions.find((o) => o.id === simSelectedOptionId) ||
    currentSimOptions.find((o) => o.opensFields) ||
    currentSimOptions[0] ||
    null;
  const simWantsCustomization = Boolean(currentSimSelectedOption?.opensFields);

  // Simula a compra de um produto personalizado na Loja Virtual
  async function handleSimulateCustomerPurchase(e: React.FormEvent) {
    e.preventDefault();
    if (!currentSimProduct) return;

    if (simWantsCustomization && currentSimRule) {
      for (const f of currentSimRule.fields) {
        if (f.required && (f.type === "text" || f.type === "number")) {
          const val = (simFieldValues[f.label] || "").trim();
          if (!val) {
            showNotification(
              `O cliente precisa preencher o campo obrigatório: "${f.label}"`,
              "error"
            );
            return;
          }
        }
      }
    }

    setSimSubmittingOrder(true);
    try {
      const extraPrice = Number(currentSimSelectedOption?.extraPrice || 0);

      const variantSelected = currentSimSelectedOption
        ? `${currentSimSelectedOption.label}${
            extraPrice > 0 ? ` (+ ${formatBRL(extraPrice)})` : ""
          }`
        : "Sem personalização";

      const res = await fetch("/api/storefront/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: "demo-store",
          customerName: simCustomerName || "Cliente da Loja",
          productId: currentSimProduct.id,
          productName: `${currentSimProduct.name} (Tam/Aro: ${simBaseSize})`,
          variantSelected,
          ruleId: currentSimRule?.id || "",
          ruleName: currentSimRule?.name || "Padrão",
          extraPrice,
          values: simWantsCustomization ? simFieldValues : { Status: "Sem personalização" },
          syncedToOrderNote: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      await loadAllData();
      showNotification(
        "Pedido personalizado registrado com sucesso! Veja os dados recebidos na aba 'Pedidos Personalizados'."
      );
      setActiveTab("orders");
    } catch (err: any) {
      showNotification(err.message, "error");
    } finally {
      setSimSubmittingOrder(false);
    }
  }

  async function handleDisconnectStore(storeIdToDisconnect?: string) {
    try {
      const res = await fetch("/api/nuvemshop/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disconnect_store",
          storeId: storeIdToDisconnect,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadAllData();
      showNotification(
        "Loja desconectada do App! Clique em 'Conectar / Reinstalar Loja (1 Clique)' para reinstalar."
      );
    } catch (err: any) {
      showNotification(err.message, "error");
    }
  }

  async function handleManualConnect(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/nuvemshop/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_connect",
          storeId: manualStoreId,
          accessToken: manualToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await loadAllData();
      showNotification(
        `Loja #${manualStoreId} conectada! ${data.productsCount} produtos e ${data.categoriesCount} categorias sincronizados.`
      );
    } catch (err: any) {
      showNotification(err.message, "error");
    }
  }

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopiedUrl(label);
    setTimeout(() => setCopiedUrl(""), 2500);
  }

  const connectedRealStore = Object.values(stores).find(
    (s) => s.storeId !== "demo-store" && s.accessToken
  );

  // Preço final calculado no Simulador da Loja Virtual
  const simBasePrice = currentSimProduct?.price || 0;
  const simExtraPrice = Number(currentSimSelectedOption?.extraPrice || 0);
  const simTotalPrice = simBasePrice + simExtraPrice;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f8]">
      {/* Notificação Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-lg border text-sm font-medium transition-all ${
            toast.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-slate-900 border-slate-800 text-white"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Topbar Estilo Nimbus Nuvemshop */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-nuvem-500 flex items-center justify-center text-white font-bold shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-slate-900 text-base sm:text-lg leading-tight">
                  PersonalizaPro
                </h1>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-nuvem-50 text-nuvem-600 border border-nuvem-100">
                  App Nuvemshop #{appId}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Variantes Condicionais (Sim/Não) com Campos de Texto e Acréscimo de Valor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {connectedRealStore ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Conectado: {connectedRealStore.storeName} (#{connectedRealStore.storeId})
                </span>
                <a
                  href={`https://www.nuvemshop.com.br/apps/${appId}/authorize`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 transition"
                  title="Reautorizar e reinstalar o app na Nuvemshop"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reinstalar
                </a>
                <button
                  type="button"
                  onClick={() => handleDisconnectStore(connectedRealStore.storeId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition"
                  title="Desconectar / Desinstalar loja atual"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Desinstalar
                </button>
              </div>
            ) : (
              <a
                href={`https://www.nuvemshop.com.br/apps/${appId}/authorize`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Conectar Loja Nuvemshop (1 Clique)
              </a>
            )}

            <button
              onClick={() => setActiveTab("simulator")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-nuvem-500 text-white hover:bg-nuvem-600 shadow-sm transition"
            >
              <Eye className="w-4 h-4" />
              Testar como Cliente da Loja
            </button>
          </div>
        </div>

        {/* Navegação de Abas */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-1 overflow-x-auto border-t border-slate-100">
          <button
            onClick={() => setActiveTab("builder")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition whitespace-nowrap ${
              activeTab === "builder"
                ? "border-nuvem-500 text-nuvem-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sliders className="w-4 h-4" />
            1. Configurar Regras e Variantes ({rules.length})
          </button>

          <button
            onClick={() => setActiveTab("simulator")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition whitespace-nowrap ${
              activeTab === "simulator"
                ? "border-nuvem-500 text-nuvem-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Eye className="w-4 h-4" />
            2. Simulador da Página do Produto (Ao Vivo)
          </button>

          <button
            onClick={() => setActiveTab("orders")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition whitespace-nowrap ${
              activeTab === "orders"
                ? "border-nuvem-500 text-nuvem-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            3. Pedidos Personalizados ({orders.length})
          </button>

          <button
            onClick={() => setActiveTab("integration")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition whitespace-nowrap ${
              activeTab === "integration"
                ? "border-nuvem-500 text-nuvem-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Settings className="w-4 h-4" />
            4. Conexão Nuvemshop (App ID 23812)
          </button>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1">
        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
            <RefreshCw className="w-8 h-8 text-nuvem-500 animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-600 font-medium">
              Carregando regras de personalização...
            </p>
          </div>
        ) : null}

        {/* =====================================================================
            ABA 1: CONSTRUTOR DE REGRAS (PAINEL DO LOJISTA)
           ===================================================================== */}
        {!loading && activeTab === "builder" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Coluna Esquerda: Lista de Regras e Templates Rápidos */}
            <div className="lg:col-span-4 space-y-5">
              {/* Card de Regras Ativas */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-slate-900 text-sm uppercase tracking-wider">
                    Suas Regras de Personalização
                  </h2>
                  <button
                    onClick={() => applyPresetTemplate("blank")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-nuvem-600 hover:text-nuvem-700 bg-nuvem-50 px-2.5 py-1.5 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nova Regra
                  </button>
                </div>

                <div className="space-y-2.5">
                  {rules.map((r) => {
                    const isSelected = editingRule?.id === r.id;
                    return (
                      <div
                        key={r.id}
                        onClick={() => setEditingRule(r)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? "border-nuvem-500 bg-nuvem-50/60 ring-2 ring-nuvem-500/15"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {r.previewStyle === "jersey" ? (
                              <Shirt className="w-4 h-4 text-nuvem-600 shrink-0" />
                            ) : r.previewStyle === "ring" ? (
                              <Gem className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : (
                              <Tag className="w-4 h-4 text-slate-600 shrink-0" />
                            )}
                            <span className="font-bold text-sm text-slate-900">
                              {r.name}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              r.active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {r.active ? "Ativa" : "Pausada"}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 mt-1.5 line-clamp-1">
                          Pergunta: <strong>{r.variantQuestionLabel}</strong>
                        </p>

                        <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-xs text-slate-500">
                          <span>
                            {getNormalizedOptions(r).length} opções • {r.fields.length} campo(s)
                          </span>
                          <span className="font-bold text-nuvem-600">
                            {formatRulePriceRange(r)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Card de Templates Prontos */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 text-sm mb-1">
                  Templates Prontos para Lojistas
                </h3>
                <p className="text-xs text-slate-500 mb-3.5">
                  Carregue um modelo pronto de Camiseta de Time ou Aliança com 1 clique:
                </p>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => applyPresetTemplate("jersey")}
                    className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-nuvem-500 hover:bg-nuvem-50/40 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                      <Shirt className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        Template Camiseta de Time
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Múltiplas opções: Lisa (R$ 0), Pequena (+R$ 30) e Grande (+R$ 50)
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => applyPresetTemplate("ring")}
                    className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 text-left transition"
                  >
                    <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                      <Gem className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        Template Gravação de Alianças
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Pergunta Sim/Não + Aliança 1 e 2 + Símbolos (❤️, ∞) + Fonte
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Coluna Direita: Editor Completo da Regra Selecionada */}
            <div className="lg:col-span-8">
              {editingRule ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  {/* Cabeçalho do Editor */}
                  <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-nuvem-100 font-semibold">
                        Configurando Regra do Lojista
                      </span>
                      <h2 className="text-lg font-bold">{editingRule.name}</h2>
                    </div>
                    <div className="flex items-center gap-2">
                      {rules.some((r) => r.id === editingRule.id) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(editingRule.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-500/20 text-red-200 hover:bg-red-500/30 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveRule}
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs sm:text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition shadow"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {saving ? "Salvando..." : "Salvar Regra"}
                      </button>
                    </div>
                  </div>

                  <div className="p-6 space-y-8">
                    {/* PASSO 1: Nome Interno e Status */}
                    <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                          Nome de Identificação da Regra (Para o Lojista)
                        </label>
                        <input
                          type="text"
                          value={editingRule.name}
                          onChange={(e) =>
                            setEditingRule({ ...editingRule, name: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:border-nuvem-500"
                          placeholder="Ex: Personalização Camisetas de Time"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                          Status na Loja
                        </label>
                        <select
                          value={editingRule.active ? "true" : "false"}
                          onChange={(e) =>
                            setEditingRule({
                              ...editingRule,
                              active: e.target.value === "true",
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                        >
                          <option value="true">✅ Ativa na Loja</option>
                          <option value="false">⏸️ Pausada</option>
                        </select>
                      </div>
                    </section>

                    {/* PASSO 2: ONDE A VARIANTE DEVE APARECER (PRODUTOS OU CATEGORIAS) */}
                    <section className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                      <div className="flex items-center gap-2">
                        <Layers className="w-5 h-5 text-nuvem-600" />
                        <h3 className="font-bold text-slate-900 text-sm">
                          Onde esta variante de personalização deve aparecer?
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingRule({ ...editingRule, targetType: "categories" })
                          }
                          className={`p-3 rounded-xl border text-left transition ${
                            editingRule.targetType === "categories"
                              ? "border-nuvem-500 bg-white ring-2 ring-nuvem-500/15"
                              : "border-slate-200 bg-white/60 hover:bg-white"
                          }`}
                        >
                          <div className="font-bold text-xs text-slate-900">
                            Por Categoria
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Ex: Todas as Camisetas ou Alianças
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setEditingRule({ ...editingRule, targetType: "products" })
                          }
                          className={`p-3 rounded-xl border text-left transition ${
                            editingRule.targetType === "products"
                              ? "border-nuvem-500 bg-white ring-2 ring-nuvem-500/15"
                              : "border-slate-200 bg-white/60 hover:bg-white"
                          }`}
                        >
                          <div className="font-bold text-xs text-slate-900">
                            Produtos Específicos
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Escolher produto por produto
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setEditingRule({ ...editingRule, targetType: "all" })
                          }
                          className={`p-3 rounded-xl border text-left transition ${
                            editingRule.targetType === "all"
                              ? "border-nuvem-500 bg-white ring-2 ring-nuvem-500/15"
                              : "border-slate-200 bg-white/60 hover:bg-white"
                          }`}
                        >
                          <div className="font-bold text-xs text-slate-900">
                            Todos os Produtos
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Aparece no catálogo inteiro
                          </div>
                        </button>
                      </div>

                      {/* Seletor de Categorias */}
                      {editingRule.targetType === "categories" && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-2">
                            Marque as Categorias onde a variante vai aparecer:
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {catalogCategories.map((cat) => {
                              const checked = editingRule.targetCategoryIds.includes(
                                cat.id
                              );
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => toggleCategoryInRule(cat)}
                                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                                    checked
                                      ? "bg-nuvem-500 text-white border-nuvem-500 shadow-sm"
                                      : "bg-white text-slate-700 border-slate-300 hover:border-nuvem-500"
                                  }`}
                                >
                                  <span>{checked ? "✓" : "+"}</span>
                                  <span>{cat.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Seletor de Produtos */}
                      {editingRule.targetType !== "all" && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-2">
                            Produtos vinculados ({editingRule.targetProductIds.length}{" "}
                            selecionado(s)):
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {catalogProducts.map((prod) => {
                              const checked = editingRule.targetProductIds.includes(
                                prod.id
                              );
                              return (
                                <div
                                  key={prod.id}
                                  onClick={() => toggleProductInRule(prod)}
                                  className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition ${
                                    checked
                                      ? "bg-nuvem-50 border-nuvem-500 text-nuvem-900 font-semibold"
                                      : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                  }`}
                                >
                                  <div className="truncate pr-2">
                                    <div>{prod.name}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {prod.categoryNames.join(", ")} •{" "}
                                      {formatBRL(prod.price)}
                                    </div>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {}}
                                    className="w-4 h-4 accent-nuvem-500 shrink-0"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* PASSO 3: PERGUNTA DA VARIANTE E MÚLTIPLAS OPÇÕES COM VALORES */}
                    <section className="p-5 rounded-2xl bg-nuvem-50/50 border border-nuvem-100 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-5 h-5 text-nuvem-600" />
                          <div>
                            <h3 className="font-bold text-slate-900 text-sm">
                              Opções da Variante e Valores Adicionais
                            </h3>
                            <p className="text-xs text-slate-500">
                              Adicione quantas opções quiser (ex: Sem personalização R$ 0,
                              Personalização Pequena +R$ 30, Personalização Grande +R$ 50).
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={addVariantOptionToRule}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-nuvem-500 text-white hover:bg-nuvem-600 transition shadow-sm"
                        >
                          <Plus className="w-4 h-4" />
                          Adicionar Opção com Valor
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Nome/Pergunta da Variante que aparece para o cliente:
                        </label>
                        <input
                          type="text"
                          value={editingRule.variantQuestionLabel}
                          onChange={(e) =>
                            setEditingRule({
                              ...editingRule,
                              variantQuestionLabel: e.target.value,
                            })
                          }
                          placeholder='Ex: "Deseja fazer gravação?" ou "Deseja personalizar sua camiseta?"'
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium bg-white"
                        />
                      </div>

                      {/* Lista Dinâmica de Opções da Variante */}
                      <div className="space-y-2.5">
                        {getNormalizedOptions(editingRule).map((opt, idx) => (
                          <div
                            key={opt.id}
                            className="p-3.5 rounded-xl border border-nuvem-200/80 bg-white shadow-sm grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                          >
                            <div className="sm:col-span-5">
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                Opção #{idx + 1} (Nome exibido na loja)
                              </label>
                              <input
                                type="text"
                                value={opt.label}
                                onChange={(e) =>
                                  updateVariantOptionInRule(opt.id, {
                                    label: e.target.value,
                                  })
                                }
                                placeholder="Ex: Personalização Grande"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                              />
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-bold text-nuvem-700 mb-1">
                                Acréscimo de Valor (R$)
                              </label>
                              <input
                                type="number"
                                step="0.50"
                                min="0"
                                value={opt.extraPrice}
                                onChange={(e) =>
                                  updateVariantOptionInRule(opt.id, {
                                    extraPrice: parseFloat(e.target.value) || 0,
                                  })
                                }
                                className="w-full px-3 py-2 rounded-lg border border-nuvem-500 text-xs font-bold text-nuvem-700 bg-white"
                              />
                            </div>

                            <div className="sm:col-span-3 flex items-center pb-2">
                              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={opt.opensFields}
                                  onChange={(e) =>
                                    updateVariantOptionInRule(opt.id, {
                                      opensFields: e.target.checked,
                                    })
                                  }
                                  className="w-4 h-4 accent-nuvem-500 rounded"
                                />
                                <span>Abre campo de escrita</span>
                              </label>
                            </div>

                            <div className="sm:col-span-1 flex justify-end pb-1.5">
                              <button
                                type="button"
                                onClick={() => removeVariantOptionFromRule(opt.id)}
                                title="Remover esta opção"
                                className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="sm:col-span-12 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                              <span>
                                Como aparecerá na Nuvemshop:{" "}
                                <strong className="text-slate-800">
                                  {opt.extraPrice > 0
                                    ? `${opt.label} (+R$ ${Number(opt.extraPrice)
                                        .toFixed(2)
                                        .replace(".", ",")})`
                                    : opt.label}
                                </strong>
                              </span>
                              <span
                                className={`font-semibold px-2 py-0.5 rounded-full ${
                                  opt.opensFields
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {opt.opensFields
                                  ? "✏️ Mostra campos de texto"
                                  : "Sem campos de texto"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-nuvem-100">
                        <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingRule.syncVariantToNuvemshop}
                            onChange={(e) =>
                              setEditingRule({
                                ...editingRule,
                                syncVariantToNuvemshop: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-nuvem-500 rounded"
                          />
                          <span>
                            Sincronizar automaticamente todas as{" "}
                            <strong>{getNormalizedOptions(editingRule).length} opções</strong>{" "}
                            com seus respectivos preços no checkout da Nuvemshop
                          </span>
                        </label>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-600">
                            Estilo do Preview Visual:
                          </span>
                          <select
                            value={editingRule.previewStyle}
                            onChange={(e) =>
                              setEditingRule({
                                ...editingRule,
                                previewStyle: e.target.value as any,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                          >
                            <option value="jersey">👕 Costas de Camiseta de Time</option>
                            <option value="ring">💍 Aliança Gravada a Laser</option>
                            <option value="minimal">📝 Resumo Minimalista</option>
                          </select>
                        </div>
                      </div>
                    </section>

                    {/* PASSO 4: CAMPOS QUE APARECEM QUANDO O CLIENTE CLICA EM UMA OPÇÃO DE PERSONALIZAÇÃO */}
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm">
                            Campos que abrem ao escolher uma opção personalizada
                          </h3>
                          <p className="text-xs text-slate-500">
                            Adicione quantos campos quiser (frase nas costas, número,
                            gravação aliança 1 e 2, seletor de fonte ou símbolos).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={addFieldToRule}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-nuvem-500 text-white hover:bg-nuvem-600 transition shadow-sm"
                        >
                          <Plus className="w-4 h-4" />
                          Adicionar Campo
                        </button>
                      </div>

                      <div className="space-y-3">
                        {editingRule.fields.map((field, index) => (
                          <div
                            key={field.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-nuvem-600 uppercase">
                                Campo #{index + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeFieldFromRule(field.id)}
                                className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remover campo
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                              <div className="sm:col-span-5">
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  Título do Campo
                                </label>
                                <input
                                  type="text"
                                  value={field.label}
                                  onChange={(e) =>
                                    updateFieldInRule(field.id, {
                                      label: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                                />
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  Tipo de Campo
                                </label>
                                <select
                                  value={field.type}
                                  onChange={(e) =>
                                    updateFieldInRule(field.id, {
                                      type: e.target.value as FieldType,
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium bg-white"
                                >
                                  <option value="text">Texto Livre (Frase/Nome)</option>
                                  <option value="number">Apenas Números (Camisa)</option>
                                  <option value="select">Lista de Opções (Fonte)</option>
                                  <option value="symbols">Botões de Símbolos (❤️, ∞)</option>
                                </select>
                              </div>

                              {(field.type === "text" || field.type === "number") && (
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                    Máx. Caracteres
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={field.maxLength || 20}
                                    onChange={(e) =>
                                      updateFieldInRule(field.id, {
                                        maxLength: parseInt(e.target.value) || 20,
                                      })
                                    }
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                                  />
                                </div>
                              )}

                              <div className="sm:col-span-2 flex items-end pb-1">
                                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={field.required}
                                    onChange={(e) =>
                                      updateFieldInRule(field.id, {
                                        required: e.target.checked,
                                      })
                                    }
                                    className="w-4 h-4 accent-nuvem-500"
                                  />
                                  Obrigatório
                                </label>
                              </div>
                            </div>

                            {(field.type === "text" || field.type === "number") && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                    Exemplo dentro do campo (Placeholder)
                                  </label>
                                  <input
                                    type="text"
                                    value={field.placeholder || ""}
                                    onChange={(e) =>
                                      updateFieldInRule(field.id, {
                                        placeholder: e.target.value,
                                      })
                                    }
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                    Dica abaixo do campo
                                  </label>
                                  <input
                                    type="text"
                                    value={field.helperText || ""}
                                    onChange={(e) =>
                                      updateFieldInRule(field.id, {
                                        helperText: e.target.value,
                                      })
                                    }
                                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                                  />
                                </div>
                              </div>
                            )}

                            {(field.type === "select" || field.type === "symbols") && (
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                  Opções separadas por vírgula:
                                </label>
                                <input
                                  type="text"
                                  value={(field.options || []).join(", ")}
                                  onChange={(e) =>
                                    updateFieldInRule(field.id, {
                                      options: e.target.value
                                        .split(",")
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                  placeholder="Ex: ❤️, ∞, ★, 💍"
                                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {/* =====================================================================
            ABA 2: SIMULADOR DA LOJA VIRTUAL (EXPERIÊNCIA DO CLIENTE FINAL)
           ===================================================================== */}
        {!loading && activeTab === "simulator" && (
          <div className="space-y-6">
            {/* Barra de Seleção de Produto para Testar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-nuvem-600 bg-nuvem-50 px-3 py-1.5 rounded-lg">
                  Simulador da Loja Nuvemshop
                </span>
                <span className="text-xs sm:text-sm text-slate-600">
                  Escolha um produto abaixo para ver como a variante{" "}
                  <strong>Sim / Não</strong> e o preço reagem na hora:
                </span>
              </div>

              <div className="flex items-center gap-2">
                {catalogProducts.map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => {
                      setSimProductId(prod.id);
                      setSimFieldValues({});
                      setSimSelectedOptionId("");
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                      simProductId === prod.id
                        ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:border-slate-400"
                    }`}
                  >
                    {prod.categoryIds.includes("cat-camisetas") ? "👕 " : "💍 "}
                    {prod.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Página de Produto Simulada */}
            {currentSimProduct && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                {/* Coluna Esquerda: Foto & Preview Visual ao Vivo (Camiseta ou Aliança) */}
                <div className="lg:col-span-6 bg-slate-900 text-white p-8 flex flex-col items-center justify-center relative min-h-[420px]">
                  <span className="absolute top-4 left-4 text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white/10 text-slate-200">
                    Preview em Tempo Real para o Cliente
                  </span>

                  {/* PREVIEW VISUAL 1: COSTAS DE CAMISETA DE TIME */}
                  {currentSimRule?.previewStyle === "jersey" ? (
                    <div className="text-center my-4">
                      <div className="relative w-64 h-72 mx-auto rounded-t-3xl rounded-b-xl bg-gradient-to-b from-yellow-400 via-yellow-400 to-amber-500 border-4 border-emerald-700 shadow-2xl flex flex-col items-center justify-center p-6 select-none">
                        {/* Gola e mangas estilizadas */}
                        <div className="w-20 h-6 bg-emerald-700 rounded-b-full absolute top-0" />
                        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-900/70 mb-2">
                          Costas da Camisa
                        </div>

                        {simWantsCustomization ? (
                          <>
                            <div className="font-black text-emerald-900 tracking-wider text-xl sm:text-2xl uppercase break-all leading-tight min-h-[32px]">
                              {Object.values(simFieldValues)[0] || "SEU NOME"}
                            </div>
                            <div className="font-black text-emerald-900 text-7xl sm:text-8xl leading-none mt-2 drop-shadow-sm">
                              {Object.values(simFieldValues)[1] || "10"}
                            </div>
                          </>
                        ) : (
                          <div className="text-emerald-950/60 font-bold text-sm px-4 py-2 rounded-lg bg-black/5">
                            Camisa Lisa (Sem Estampa nas Costas)
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 mt-4">
                        {simWantsCustomization
                          ? "✨ Digite o nome e número ao lado para ver na camisa!"
                          : "Cliente selecionou a opção Não (sem personalização)."}
                      </p>
                    </div>
                  ) : currentSimRule?.previewStyle === "ring" ? (
                    /* PREVIEW VISUAL 2: GRAVAÇÃO INTERNA DE ALIANÇAS */
                    <div className="text-center my-4 w-full max-w-md space-y-5">
                      <div className="mx-auto w-56 h-32 rounded-full border-[14px] border-amber-400 bg-gradient-to-inner from-amber-200/20 to-transparent shadow-[0_0_50px_rgba(251,191,36,0.25)] flex items-center justify-center px-4">
                        <span className="text-amber-200 text-xs uppercase tracking-widest font-semibold">
                          Ouro 18k / Prata
                        </span>
                      </div>

                      {simWantsCustomization ? (
                        <div className="space-y-2.5 bg-white/10 backdrop-blur-sm p-4 rounded-2xl border border-white/15">
                          <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                            Simulação da Gravação Interna a Laser
                          </div>
                          <div className="py-2 px-3 rounded-lg bg-gradient-to-r from-amber-500/20 via-amber-300/30 to-amber-500/20 border border-amber-400/40 text-amber-100 text-base italic font-serif">
                            Aliança 1:{" "}
                            <strong>
                              {Object.values(simFieldValues)[0] || "Ana ❤️ 12/06/2026"}
                            </strong>
                          </div>
                          <div className="py-2 px-3 rounded-lg bg-gradient-to-r from-amber-500/20 via-amber-300/30 to-amber-500/20 border border-amber-400/40 text-amber-100 text-base italic font-serif">
                            Aliança 2:{" "}
                            <strong>
                              {Object.values(simFieldValues)[1] || "Lucas ❤️ 12/06/2026"}
                            </strong>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-300 bg-white/10 px-4 py-2.5 rounded-xl">
                          Alianças Lisas (Cliente escolheu &quot;Não&quot; para gravação)
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center p-6">
                      <ShoppingBag className="w-16 h-16 text-nuvem-400 mx-auto mb-3" />
                      <h4 className="font-bold text-lg">{currentSimProduct.name}</h4>
                    </div>
                  )}
                </div>

                {/* Coluna Direita: Formulário de Compra da Nuvemshop + Nosso Widget Injetado */}
                <form
                  onSubmit={handleSimulateCustomerPurchase}
                  className="lg:col-span-6 p-6 sm:p-8 space-y-5"
                >
                  <div>
                    <div className="text-xs font-semibold text-nuvem-600 uppercase tracking-wider">
                      {currentSimProduct.categoryNames.join(" • ")}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                      {currentSimProduct.name}
                    </h2>

                    {/* Preço que atualiza automaticamente quando o cliente marca Sim ou Não */}
                    <div className="mt-3 flex items-baseline gap-3">
                      <span className="text-2xl sm:text-3xl font-black text-slate-900">
                        {formatBRL(simTotalPrice)}
                      </span>
                      {simExtraPrice > 0 && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                          Inclui + {formatBRL(simExtraPrice)} da personalização
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Variante padrão da Nuvemshop (Tamanho / Aro) */}
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                      {currentSimProduct.categoryIds.includes("cat-camisetas")
                        ? "Tamanho da Camisa:"
                        : "Numeração do Aro:"}
                    </label>
                    <div className="flex gap-2">
                      {(currentSimProduct.categoryIds.includes("cat-camisetas")
                        ? ["P", "M", "G", "GG"]
                        : ["Aro 16", "Aro 18", "Aro 20", "Aro 22"]
                      ).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSimBaseSize(sz)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
                            simBaseSize === sz
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* ==========================================================
                      WIDGET PERSONALIZAPRO INJETADO NA PÁGINA DO PRODUTO
                     ========================================================== */}
                  {currentSimRule ? (
                    <div className="p-4 rounded-2xl border-2 border-nuvem-500/30 bg-nuvem-50/30 space-y-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-sm font-bold text-slate-900">
                            {currentSimRule.variantQuestionLabel}
                          </label>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-nuvem-100 text-nuvem-700">
                            Variante PersonalizaPro
                          </span>
                        </div>

                        {/* Botões de todas as opções configuradas pelo lojista */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2.5">
                          {currentSimOptions.map((opt) => {
                            const isSelected = currentSimSelectedOption?.id === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSimSelectedOptionId(opt.id)}
                                className={`p-3 rounded-xl border-2 text-left text-xs font-bold transition ${
                                  isSelected
                                    ? "border-nuvem-500 bg-nuvem-50 text-nuvem-700"
                                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                                }`}
                              >
                                <div>
                                  {isSelected ? "●" : "○"} {opt.label}
                                </div>
                                <div
                                  className={`text-[11px] mt-0.5 ${
                                    opt.extraPrice > 0
                                      ? "font-semibold text-nuvem-600"
                                      : "font-normal text-slate-500"
                                  }`}
                                >
                                  {opt.extraPrice > 0
                                    ? `+ ${formatBRL(opt.extraPrice)} no valor`
                                    : `Sem acréscimo (${formatBRL(simBasePrice)})`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Campos Condicionais: Só aparecem quando "SIM" está selecionado! */}
                      {simWantsCustomization && (
                        <div className="pt-3 border-t border-dashed border-nuvem-200 space-y-3.5 animate-fadeIn">
                          {currentSimRule.fields.map((field) => {
                            const currentVal = simFieldValues[field.label] || "";
                            return (
                              <div key={field.id}>
                                <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1">
                                  <span>
                                    {field.label}{" "}
                                    {field.required && (
                                      <span className="text-red-500">*</span>
                                    )}
                                  </span>
                                  {field.maxLength && (
                                    <span className="text-[11px] text-slate-500 font-medium">
                                      {currentVal.length}/{field.maxLength}
                                    </span>
                                  )}
                                </div>

                                {(field.type === "text" || field.type === "number") && (
                                  <input
                                    type="text"
                                    value={currentVal}
                                    placeholder={field.placeholder}
                                    maxLength={field.maxLength}
                                    onFocus={() => setActiveTextInputLabel(field.label)}
                                    onChange={(e) => {
                                      let v = e.target.value;
                                      if (field.type === "number") {
                                        v = v.replace(/[^0-9]/g, "");
                                      }
                                      if (field.uppercaseOnly) {
                                        v = v.toUpperCase();
                                      }
                                      setSimFieldValues({
                                        ...simFieldValues,
                                        [field.label]: v,
                                      });
                                    }}
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-nuvem-500"
                                  />
                                )}

                                {field.type === "select" && (
                                  <select
                                    value={
                                      currentVal || (field.options && field.options[0]) || ""
                                    }
                                    onChange={(e) =>
                                      setSimFieldValues({
                                        ...simFieldValues,
                                        [field.label]: e.target.value,
                                      })
                                    }
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                                  >
                                    {(field.options || []).map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                )}

                                {field.type === "symbols" && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {(field.options || ["❤️", "∞", "★", "💍"]).map(
                                      (sym) => (
                                        <button
                                          key={sym}
                                          type="button"
                                          onClick={() => {
                                            const firstTextField =
                                              currentSimRule.fields.find(
                                                (f) => f.type === "text"
                                              );
                                            const targetLabel =
                                              activeTextInputLabel ||
                                              firstTextField?.label ||
                                              "";
                                            if (!targetLabel) return;
                                            const prev =
                                              simFieldValues[targetLabel] || "";
                                            setSimFieldValues({
                                              ...simFieldValues,
                                              [targetLabel]: prev + sym,
                                            });
                                          }}
                                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-nuvem-50 hover:border-nuvem-400 text-base transition"
                                        >
                                          {sym}
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}

                                {field.helperText && (
                                  <p className="text-[11px] text-slate-500 mt-1">
                                    {field.helperText}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      Este produto ainda não está vinculado a nenhuma regra ativa.
                      Marque-o na aba 1!
                    </div>
                  )}

                  {/* Nome do comprador para simular registro do pedido */}
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <input
                      type="text"
                      value={simCustomerName}
                      onChange={(e) => setSimCustomerName(e.target.value)}
                      placeholder="Seu nome para simular o pedido"
                      className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs flex-1"
                    />
                    <button
                      type="submit"
                      disabled={simSubmittingOrder}
                      className="px-6 py-3 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white shadow-md transition"
                    >
                      {simSubmittingOrder
                        ? "Adicionando..."
                        : `Comprar Agora • ${formatBRL(simTotalPrice)}`}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            ABA 3: PEDIDOS PERSONALIZADOS RECEBIDOS PELO LOJISTA
           ===================================================================== */}
        {!loading && activeTab === "orders" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Pedidos com Personalização Recebidos
                </h2>
                <p className="text-xs text-slate-500">
                  Todos os textos de camisetas e gravações de alianças são salvos aqui e
                  enviados automaticamente para as{" "}
                  <strong>Notas do Pedido na Nuvemshop</strong>.
                </p>
              </div>
              <button
                onClick={() => setActiveTab("simulator")}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-nuvem-500 text-white hover:bg-nuvem-600 transition"
              >
                + Simular Novo Pedido Personalizado
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-nuvem-600">
                          Pedido {ord.orderNumber || `#${ord.orderId}`}
                        </span>
                        <span className="text-xs font-semibold text-slate-700">
                          • {ord.customerName}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 mt-1">
                        {ord.productName}
                      </div>
                    </div>

                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ✓ Gravado na Nota do Pedido
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-600">
                      Variante escolhida:{" "}
                      <strong className="text-slate-900">{ord.variantSelected}</strong>
                    </div>
                    {Object.entries(ord.values).map(([label, val]) => (
                      <div
                        key={label}
                        className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70"
                      >
                        <span className="text-slate-500">{label}:</span>
                        <span className="font-bold text-slate-900 bg-yellow-100 px-2 py-0.5 rounded">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Regra: {ord.ruleName}</span>
                    <span>
                      {new Date(ord.createdAt).toLocaleString("pt-BR", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =====================================================================
            ABA 4: CONEXÃO OFICIAL NUVEMSHOP (APP ID 23812)
           ===================================================================== */}
        {!loading && activeTab === "integration" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-nuvem-50 text-nuvem-600 flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    Credenciais Nuvemshop Configuradas (App ID 23812)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Seu App ID e Client Secret já estão ativos no servidor.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">App ID:</span>
                  <code className="font-bold text-slate-900 bg-white px-2.5 py-1 rounded border">
                    23812
                  </code>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Client Secret:</span>
                  <code className="font-bold text-slate-900 bg-white px-2.5 py-1 rounded border">
                    d4eb2d1a105e...3ada3c (Configurado)
                  </code>
                </div>
              </div>

              {/* CARD DESTAQUE: LINK DIRETO 1 CLIQUE PARA O CLIENTE / LOJISTA */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-nuvem-600 to-nuvem-500 text-white space-y-3 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20">
                    Conexão Direta Sem Digitar ID ou Token
                  </span>
                  <span className="text-xs font-semibold text-nuvem-100">
                    App ID #{appId}
                  </span>
                </div>
                <h3 className="font-bold text-base sm:text-lg leading-snug">
                  Link Direto de Instalação para o Lojista (1 Clique)
                </h3>
                <p className="text-xs text-nuvem-100 leading-relaxed">
                  Envie este link para o lojista ou clique no botão abaixo. A própria
                  Nuvemshop identifica a loja logada, pede a permissão em 1 clique e já
                  conecta os produtos automaticamente sem precisar preencher ID!
                </p>

                <div className="p-2.5 rounded-xl bg-black/25 border border-white/15 flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-white truncate">
                    {`https://www.nuvemshop.com.br/apps/${appId}/authorize`}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `https://www.nuvemshop.com.br/apps/${appId}/authorize`,
                        "direct-nuvem-link"
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-white text-nuvem-700 hover:bg-nuvem-50 text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    {copiedUrl === "direct-nuvem-link" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Link Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar Link Direto
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={`https://www.nuvemshop.com.br/apps/${appId}/authorize`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs sm:text-sm shadow transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir Link Direto da Nuvemshop Agora
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `${currentOrigin}/api/auth/install`,
                        "short-install-link"
                      )
                    }
                    className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
                  >
                    {copiedUrl === "short-install-link"
                      ? "✓ Link do App Copiado!"
                      : `Copiar Link Curto (${currentOrigin}/api/auth/install)`}
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">
                  URLs para colar no Painel de Parceiros da Nuvemshop:
                </h3>

                {[
                  {
                    label: "URL de Redirecionamento (Callback OAuth)",
                    url: `${currentOrigin}/api/auth/callback`,
                  },
                  {
                    label: "URL de Instalação Direta do App",
                    url: `${currentOrigin}/api/auth/install`,
                  },
                  {
                    label: "URL do Script Storefront (Widget na Loja)",
                    url: `${currentOrigin}/storefront-widget.js`,
                  },
                  {
                    label: "Webhook de Pedidos (order/created)",
                    url: `${currentOrigin}/api/webhooks/orders`,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="truncate">
                      <div className="text-xs font-bold text-slate-700">
                        {item.label}
                      </div>
                      <code className="text-xs text-nuvem-600">{item.url}</code>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(item.url, item.label)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                    >
                      {copiedUrl === item.label ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href={`https://www.nuvemshop.com.br/apps/${appId}/authorize`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-nuvem-500 hover:bg-nuvem-600 text-white font-bold text-xs sm:text-sm shadow-sm transition"
                >
                  <ExternalLink className="w-4 h-4" />
                  Instalar / Reinstalar OAuth na Nuvemshop (App 23812)
                </a>

                {connectedRealStore && (
                  <button
                    type="button"
                    onClick={() => handleDisconnectStore(connectedRealStore.storeId)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm shadow-sm transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Desinstalar / Desconectar Loja (#{connectedRealStore.storeId})
                  </button>
                )}
              </div>
            </div>

            {/* Conexão Rápida por Token (Para Loja Demo / Sandbox Nuvemshop) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 text-base">
                Conectar Loja com Access Token Manual
              </h3>
              <p className="text-xs text-slate-500">
                Se você já gerou um token de acesso no Painel de Parceiros ou via Postman,
                cole abaixo para sincronizar seus produtos reais imediatamente:
              </p>

              <form onSubmit={handleManualConnect} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Store ID (ID da Loja Nuvemshop)
                  </label>
                  <input
                    type="text"
                    value={manualStoreId}
                    onChange={(e) => setManualStoreId(e.target.value)}
                    placeholder="Ex: 1234567"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Access Token (Bearer)
                  </label>
                  <input
                    type="password"
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="Cole o access_token aqui..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition"
                >
                  Sincronizar Catálogo e Instalar Script na Loja
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

