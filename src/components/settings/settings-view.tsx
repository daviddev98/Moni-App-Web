"use client";

import * as React from "react";
import {
  Bell,
  DollarSign,
  Download,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  Settings,
  Sliders,
  Sun,
  Tag,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  createCategoryAction,
  createExchangeRateAction,
  updateAppSettingsAction,
  updateCategoryAction,
  updateGlobalRemindersAction,
} from "@/app/actions/moni-actions";
import type { AppSettings } from "@/application/ports/repositories";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Category, CategoryKind } from "@/domain/finance/category";
import {
  parseExchangeRateToScaled,
  type ExchangeRateRecord,
} from "@/domain/shared/exchange-rate";
import type { Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtRate } from "@/lib/utils";

interface SettingsViewProps {
  readonly settings: AppSettings;
  readonly categories: readonly Category[];
  readonly exchangeRates: readonly ExchangeRateRecord[];
  readonly today: string;
}

export function SettingsView({
  settings,
  categories,
  exchangeRates,
  today,
}: SettingsViewProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  // Global reminder state
  const [remEnabled, setRemEnabled] = React.useState(settings.globalReminders.enabled);
  const [remDaysStr, setRemDaysStr] = React.useState(
    settings.globalReminders.reminderDaysBefore.join(", ")
  );
  const [remPay, setRemPay] = React.useState(settings.globalReminders.reminderForPayment);
  const [remStmt, setRemStmt] = React.useState(settings.globalReminders.reminderForStatement);

  // Exchange rate form
  const [rateStr, setRateStr] = React.useState(
    exchangeRates[0] ? fmtRate(exchangeRates[0].rateScaled, 4) : "25.4800"
  );
  const [rateDate, setRateDate] = React.useState(today);

  // App / voice thresholds
  const [defaultCurrency, setDefaultCurrency] = React.useState<Currency>(settings.defaultCurrency);
  const [includePoints, setIncludePoints] = React.useState(settings.includePointsInLiquidity);
  const [highConf, setHighConf] = React.useState(String(settings.voiceHighConfidence));
  const [medConf, setMedConf] = React.useState(String(settings.voiceMediumConfidence));
  const [fuzzyThreshold, setFuzzyThreshold] = React.useState(String(settings.voiceFuzzyThreshold));

  // Category modal
  const [catOpen, setCatOpen] = React.useState(false);
  const [editingCat, setEditingCat] = React.useState<Category | null>(null);
  const [catName, setCatName] = React.useState("");
  const [catKind, setCatKind] = React.useState<CategoryKind>("GASTO");
  const [catColor, setCatColor] = React.useState("#0ea5e9");
  const [catKeywords, setCatKeywords] = React.useState("");

  // CSV export range
  const [csvFrom, setCsvFrom] = React.useState("");
  const [csvTo, setCsvTo] = React.useState("");

  const [saving, setSaving] = React.useState(false);

  const csvHref = React.useMemo(() => {
    const usp = new URLSearchParams();
    if (csvFrom) usp.set("from", csvFrom);
    if (csvTo) usp.set("to", csvTo);
    const qs = usp.toString();
    return qs ? `/api/export/csv?${qs}` : "/api/export/csv";
  }, [csvFrom, csvTo]);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  async function saveGlobalReminders(e: React.FormEvent) {
    e.preventDefault();
    const days = remDaysStr
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));
    setSaving(true);
    try {
      const res = await updateGlobalRemindersAction({
        enabled: remEnabled,
        reminderDaysBefore: days,
        reminderForPayment: remPay,
        reminderForStatement: remStmt,
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success("Configuración global de recordatorios guardada");
    } finally {
      setSaving(false);
    }
  }

  async function saveExchangeRate(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseExchangeRateToScaled(rateStr);
    if (!parsed.ok) {
      toast.error(parsed.error[0]?.message ?? "Tasa inválida");
      return;
    }
    setSaving(true);
    try {
      const res = await createExchangeRateAction({
        rateScaled: parsed.value,
        effectiveDate: rateDate,
        source: "MANUAL",
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(`Tasa L ${fmtRate(parsed.value, 4)} registrada`);
    } finally {
      setSaving(false);
    }
  }

  async function saveAppSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateAppSettingsAction({
        defaultCurrency,
        includePointsInLiquidity: includePoints,
        voiceHighConfidence: Number(highConf),
        voiceMediumConfidence: Number(medConf),
        voiceFuzzyThreshold: Number(fuzzyThreshold),
      });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success("Preferencias de voz y liquidez guardadas");
    } finally {
      setSaving(false);
    }
  }

  function openNewCategory() {
    setEditingCat(null);
    setCatName("");
    setCatKind("GASTO");
    setCatColor("#0ea5e9");
    setCatKeywords("");
    setCatOpen(true);
  }

  function openEditCategory(cat: Category) {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatKind(cat.kind);
    setCatColor(cat.color);
    setCatKeywords(cat.keywords.join(", "));
    setCatOpen(true);
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    const keywords = catKeywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setSaving(true);
    try {
      const res = editingCat
        ? await updateCategoryAction({
            id: editingCat.id,
            name: catName,
            kind: catKind,
            color: catColor,
            keywords,
          })
        : await createCategoryAction({
            name: catName,
            kind: catKind,
            color: catColor,
            keywords,
          });
      if (!res.ok) {
        toast.error(res.errors.map((er) => er.message).join(" · "));
        return;
      }
      toast.success(editingCat ? "Categoría actualizada" : "Categoría creada");
      setCatOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Settings className="h-6 w-6 text-primary" />
          Categorías y configuración
        </h1>
      </div>

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="general" className="gap-1.5">
            <Palette className="h-4 w-4" />
            Apariencia y General
          </TabsTrigger>
          <TabsTrigger value="fx" className="gap-1.5">
            <DollarSign className="h-4 w-4" />
            Tasa de cambio
          </TabsTrigger>
          <TabsTrigger value="reminders" className="gap-1.5">
            <Bell className="h-4 w-4" />
            Recordatorios
          </TabsTrigger>
          <TabsTrigger value="categories" className="gap-1.5">
            <Tag className="h-4 w-4" />
            Categorías y voz
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Apariencia + Parámetros Generales */}
        <TabsContent value="general" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-5 w-5 text-primary" />
                Apariencia
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { id: "light", label: "Claro", desc: "Fondo limpio y luminoso", icon: Sun },
                  { id: "dark", label: "Oscuro", desc: "Descanso visual de noche", icon: Moon },
                  {
                    id: "system",
                    label: "Sistema",
                    desc: "Sigue tu dispositivo",
                    icon: Monitor,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = mounted && theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-primary bg-accent/60 ring-1 ring-primary"
                          : "border-border bg-card hover:bg-muted/40"
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-lg",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{opt.label}</p>
                        <p className="text-xs text-muted-foreground">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-primary" />
                Parámetros generales
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveAppSettings} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-curr">Moneda por defecto</Label>
                    <Select
                      value={defaultCurrency}
                      onValueChange={(v) => setDefaultCurrency(v as Currency)}
                    >
                      <SelectTrigger id="set-curr">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="HNL">Lempiras (HNL)</SelectItem>
                        <SelectItem value="USD">Dólares (USD)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
                    <Label htmlFor="set-pts" className="text-sm font-medium cursor-pointer">
                      Incluir puntos en liquidez
                    </Label>
                    <Switch
                      id="set-pts"
                      checked={includePoints}
                      onCheckedChange={setIncludePoints}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-high">Confianza alta (≥)</Label>
                    <Input
                      id="set-high"
                      type="number"
                      step="0.05"
                      min="0.5"
                      max="1"
                      value={highConf}
                      onChange={(e) => setHighConf(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-med">Confianza media (≥)</Label>
                    <Input
                      id="set-med"
                      type="number"
                      step="0.05"
                      min="0.1"
                      max="0.9"
                      value={medConf}
                      onChange={(e) => setMedConf(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-fuzzy">Umbral difuso alias</Label>
                    <Input
                      id="set-fuzzy"
                      type="number"
                      step="0.02"
                      min="0.5"
                      max="1"
                      value={fuzzyThreshold}
                      onChange={(e) => setFuzzyThreshold(e.target.value)}
                    />
                  </div>
                </div>

                <Button type="submit" disabled={saving}>
                  Guardar preferencias
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" />
                Exportar datos (CSV)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="space-y-1.5 flex-1">
                  <Label htmlFor="csv-from">Desde (opcional)</Label>
                  <Input
                    id="csv-from"
                    type="date"
                    value={csvFrom}
                    onChange={(e) => setCsvFrom(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 flex-1">
                  <Label htmlFor="csv-to">Hasta (opcional)</Label>
                  <Input
                    id="csv-to"
                    type="date"
                    value={csvTo}
                    onChange={(e) => setCsvTo(e.target.value)}
                  />
                </div>
                <Button asChild className="gap-1.5">
                  <a href={csvHref} download>
                    <Download className="h-4 w-4" />
                    Exportar CSV
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Exchange Rate */}
        <TabsContent value="fx" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Tasa de cambio USD → HNL</CardTitle>
              <CardDescription>
                Referencia:{" "}
                <a
                  href="https://www.bch.hn/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-primary"
                >
                  Banco Central de Honduras (bch.hn)
                </a>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={saveExchangeRate}
                className="flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <div className="space-y-1.5 flex-1">
                  <Label htmlFor="fx-val">Tasa (Lempiras por 1 USD)</Label>
                  <Input
                    id="fx-val"
                    inputMode="decimal"
                    placeholder="25.4800"
                    value={rateStr}
                    onChange={(e) => setRateStr(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5 flex-1">
                  <Label htmlFor="fx-date">Fecha de vigencia</Label>
                  <Input
                    id="fx-date"
                    type="date"
                    value={rateDate}
                    onChange={(e) => setRateDate(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={saving}>
                  Registrar tasa
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Historial de tasas de cambio</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha vigencia</TableHead>
                    <TableHead>Tasa USD → HNL</TableHead>
                    <TableHead>Fuente</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exchangeRates.map((r, i) => (
                    <TableRow key={r.id}>
                      <TableCell className="tabular-nums">{fmtDate(r.effectiveDate)}</TableCell>
                      <TableCell className="font-semibold tabular-nums">
                        L {fmtRate(r.rateScaled, 4)}{" "}
                        {i === 0 && (
                          <Badge variant="positive" className="ml-2 text-[10px]">
                            Vigente
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.source}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Global Card Reminders */}
        <TabsContent value="reminders">
          <Card>
            <CardHeader>
              <CardTitle>Recordatorios de tarjetas</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveGlobalReminders} className="space-y-4 max-w-lg">
                <div className="flex items-center justify-between rounded-xl border border-border p-3.5">
                  <Label htmlFor="g-rem-on" className="text-sm font-medium cursor-pointer">
                    Activar recordatorios
                  </Label>
                  <Switch
                    id="g-rem-on"
                    checked={remEnabled}
                    onCheckedChange={setRemEnabled}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="g-rem-days">Días de anticipación por defecto (0–30)</Label>
                  <Input
                    id="g-rem-days"
                    placeholder="5, 3, 1"
                    value={remDaysStr}
                    onChange={(e) => setRemDaysStr(e.target.value)}
                  />
                </div>

                <div className="space-y-2.5">
                  <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <Switch checked={remPay} onCheckedChange={setRemPay} />
                    Avisar fecha límite de pago (solo cuando hay saldo &gt; 0)
                  </label>
                  <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <Switch checked={remStmt} onCheckedChange={setRemStmt} />
                    Avisar fecha de corte por defecto
                  </label>
                </div>

                <Button type="submit" disabled={saving}>
                  Guardar recordatorios globales
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Categories & Voice Keywords */}
        <TabsContent value="categories" className="space-y-4">
          <div className="flex items-center justify-end">
            <Button size="sm" onClick={openNewCategory} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nueva categoría
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {categories.map((cat) => (
              <Card key={cat.id}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-semibold text-sm truncate">{cat.name}</span>
                      <Badge
                        variant={cat.kind === "INGRESO" ? "positive" : "secondary"}
                        className="text-[10px]"
                      >
                        {cat.kind}
                      </Badge>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => openEditCategory(cat)}
                      aria-label={`Editar categoría ${cat.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {cat.keywords.length === 0 ? (
                      <span className="text-xs text-muted-foreground">Sin palabras clave</span>
                    ) : (
                      cat.keywords.map((kw) => (
                        <Badge key={kw} variant="outline" className="text-[10px] font-normal">
                          {kw}
                        </Badge>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Create / Edit Category Dialog */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCat ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveCategory} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Nombre</Label>
                <Input
                  id="cat-name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-kind">Tipo</Label>
                <Select value={catKind} onValueChange={(v) => setCatKind(v as CategoryKind)}>
                  <SelectTrigger id="cat-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-color">Color</Label>
              <Input
                id="cat-color"
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-10 w-24 p-1"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-kw">Palabras clave de voz (separadas por coma)</Label>
              <Input
                id="cat-kw"
                placeholder="gasolina, combustible, diesel, uber"
                value={catKeywords}
                onChange={(e) => setCatKeywords(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCatOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                Guardar categoría
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
