import { SettingsView } from "@/components/settings/settings-view";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [settings, categories, exchangeRates] = await Promise.all([
    deps.settings.getSettings(),
    deps.categories.list(),
    deps.exchangeRates.list(),
  ]);

  return (
    <SettingsView
      settings={settings}
      categories={categories}
      exchangeRates={exchangeRates}
      today={today}
    />
  );
}
