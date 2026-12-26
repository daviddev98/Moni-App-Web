# Moni — Finanzas Personales, Flujo de Caja, Tarjetas Bimoneda y Registro por Voz (Honduras)

**Moni** es un MVP demo funcional de finanzas personales diseñado para Honduras que digitaliza el control que tradicionalmente se lleva a mano en un cuaderno: cuentas de ahorro, efectivo y puntos bancarios, **tarjetas de crédito bimoneda (Lempiras `L` y Dólares `$` en la misma tarjeta)**, **Hoja de posición**, **posición neta actual y proyectada a una fecha objetivo**, **dashboard por mes o rango de fechas**, **recordatorios in-app de cortes y fechas límite de pago**, **registro inteligente por voz en español** (sin API keys) y **personalización de tema Claro, Oscuro y Sistema**.

---

## Requisitos

- **Node.js** 20 o superior (probado en Node 24)
- **pnpm** 9+ (recomendado) o **npm** 10+
- Sin servicios externos, sin Docker y sin API keys: usa **Prisma + SQLite** local (`prisma/dev.db`).

---

## Instalación y levantamiento rápido de la demo

### Con pnpm (recomendado)

```bash
pnpm install
pnpm db:reset
pnpm dev
```

Abre [http://localhost:3000](http://localhost:3000).

> **Nota sobre pnpm 10+:** si es la primera vez que instalas y pnpm pregunta por scripts de build de `@prisma/engines` / `esbuild`, el archivo `pnpm-workspace.yaml` ya incluye las aprobaciones necesarias (o ejecuta `pnpm approve-builds --all`).

### Con npm

```bash
npm install
npm run db:reset
npm run dev
```

---

## Scripts de calidad y pruebas

```bash
pnpm lint            # ESLint (Next + TypeScript strict, sin any)
pnpm typecheck       # tsc --noEmit (strict + noUncheckedIndexedAccess)
pnpm test            # Ejecuta todas las suites unitarias de Vitest
pnpm test:coverage   # Pruebas + reporte de cobertura (meta >= 90% en src/domain/**)
pnpm build           # Genera Prisma Client y construye producción de Next.js
pnpm db:seed         # Siembra nuevamente los datos ficticios sin resetear migraciones
pnpm db:reset        # Reinicia migraciones, regenera cliente y siembra la demo
```

---

## Arquitectura

Moni sigue una **arquitectura limpia** con el dominio completamente puro y determinista:

```text
src/
  domain/
    shared/          # Money (enteros en centavos), ExchangeRate (entero escalado 4 decimales), Dates (America/Tegucigalpa), Result, Errors
    finance/         # Account, CreditCard, CardCycle, CardReminders, Category, Transaction, BalanceCalculator, Consolidation, PositionSheet, TransferRules, Projection, Recurrence, Period, Aggregations
    voice/           # TextNormalizer, SpanishNumberParser, CurrencyDetector, OperationDetector, AccountMatcher, CategoryMatcher, RelativeDateParser, Confidence, VoiceCommand
  application/
    ports/           # Repositorios, Clock (inyectable), IdGenerator, VoiceCommandParserAdapter, AuditLog
    dto/             # Esquemas Zod de validación
    use-cases/       # Casos de uso (dashboard, hoja de posición, cuentas, tarjetas, movimientos, proyectados, voz, configuración, auditoría)
  infrastructure/
    db/              # PrismaClient SQLite + repositorios Prisma + repositorios en memoria para pruebas
    voice/           # DeterministicSpanishVoiceParser (activo) + LlmVoiceParserAdapter (stub opcional)
    speech/          # Hook cliente useSpeechRecognition (Web Speech API)
    audit/           # Cadena append-only con hash SHA-256 encadenado y verificación de integridad
    export/          # Exportador CSV UTF-8 con BOM (compatible con Excel en español)
  app/               # Rutas Next.js App Router, Server Actions y Route Handler CSV
  components/        # shadcn/ui, ThemeProvider/ThemeToggle, layout responsive y vistas por módulo
prisma/
  schema.prisma      # Esquema SQLite (todos los montos en Int centavos)
  seed.ts            # Datos semilla ficticios realistas de Honduras
```

**Reglas arquitectónicas clave:**
- `src/domain/**` no importa Next.js, React, Prisma, `window`, `navigator` ni usa `Date.now()` oculto: toda fecha "hoy" se inyecta mediante el puerto `Clock`.
- Ningún componente React calcula saldos, conversiones, fechas de corte/pago ni parseo de voz; delega en el dominio y en los casos de uso.

---

## Modelo financiero

### 1. Dinero exacto sin punto flotante
- Todos los montos se persisten como **enteros en centavos (`Int`)** con su **moneda original explícita** (`HNL` o `USD`). Nunca se sobrescribe la moneda original ni se usa `number` flotante para sumar o convertir dinero.
- La tasa de cambio USD→HNL se guarda como **entero escalado con 4 decimales** (ej. `25.4800` → `254800`) con fecha de vigencia e historial. Las conversiones usan aritmética `BigInt` con **redondeo half-up**.
- Referencia para actualizar manualmente la tasa: [Banco Central de Honduras (bch.hn)](https://www.bch.hn/).

### 2. Tarjetas de crédito bimoneda
- Cada tarjeta mantiene **dos saldos independientes**: deuda en `HNL` y deuda en `USD`.
- Un gasto en dólares sube únicamente la deuda en `USD` sin tocar la de `HNL`.
- Un pago mayor a la deuda genera **saldo a favor** (deuda negativa en cálculos, mostrado como "Saldo a favor" y con `0` a cubrir en recordatorios).
- La consolidación suma todas las deudas en `L` + la conversión a `L` de todas las deudas en `$` a la tasa vigente.

### 3. Posición neta y Hoja de posición (formato del cuaderno)
1. **Total disponible** = suma de cuentas líquidas activas (+ puntos bancarios si está activado) + ingresos esperados marcados como *incluir en disponible*.
2. **Deuda total consolidada** = suma de saldos en `L` de tarjetas + `(suma de saldos en $ × tasa vigente)`.
3. **Posición neta** = `Total disponible − Deuda total consolidada` (puede ser negativa).
4. **Posición neta proyectada al DD-MMM** = `Posición neta + ingresos futuros − gastos futuros` hasta la fecha objetivo (evitando doble conteo de los ya incluidos en disponible).

### 4. Prevención de doble conteo
- Las compras con tarjeta cuentan como **gasto** al momento de la compra.
- Los **pagos de tarjeta (`PAGO_TARJETA`)** y las **transferencias entre cuentas propias (`TRANSFERENCIA`)** se almacenan como una sola transacción con origen y destino y **nunca** suman a ingresos ni a gastos del período.
- Los movimientos **no se borran**: se **anulan** con motivo o se **corrigen** registrando antes/después en la bitácora SHA-256.

---

## Registro inteligente por voz y Agente de voz natural (Gemini + fallback local)

- **Dictado multimodal y agente conversacional con Gemini (`GEMINI_API_KEY`):**
  - Al configurar `GEMINI_API_KEY` en `.env`, Moni graba audio real desde el micrófono (`MediaRecorder`, compatible con Chrome, Brave, Edge, Firefox y Safari) y lo envía al servidor (`/api/voice/dictate`) usando **`gemini-2.5-flash`** para transcribir español hondureño natural y extraer los campos estructurados (validados con Zod y saneados contra el catálogo real de cuentas, tarjetas y categorías).
  - **Agente de voz natural (`/api/voice/speak` y `/api/voice/followup`):** al mostrar la pantalla de confirmación, Moni resume en voz alta con **`gemini-2.5-flash-preview-tts`** (voz natural `Aoede`) qué entendió, indica si falta algún dato o hay ambigüedad (por ejemplo, entre `FIC1` y `FIC2`) y pregunta si deseas modificar algo antes de guardar. Puedes responderle por voz o texto (*"Usa FIC1"*, *"Cambia el monto a 600"*, *"Sí, guárdalo así"*, *"Cancela"*).
  - **Cómo generar tu API key de Gemini:**
    1. Entra a [Google AI Studio — API Keys](https://aistudio.google.com/apikey) e inicia sesión con tu cuenta de Google.
    2. Haz clic en **Create API key** (Crear clave de API) y copia la clave generada (`AIza...`).
    3. Pégala en `.env` como `GEMINI_API_KEY="AIza..."` y reinicia `pnpm dev`.
- **Fallback local sin API keys:** si no configuras `GEMINI_API_KEY`, Moni sigue funcionando al 100 % usando `DeterministicSpanishVoiceParser`, reconocimiento de voz del navegador (`Web Speech API`), resumen del agente por voz del navegador (`SpeechSynthesis`) y modo texto / simulador.
- **Confirmación obligatoria:** el parser **nunca guarda automáticamente**. Siempre abre una pantalla editable mostrando el texto dictado original, nivel de confianza global y por campo, resaltado de campos faltantes y opciones clicables para resolver ambigüedades (como *"atlántida"* entre cuenta y tarjeta o *"pagué"* sin concepto).
- **Frases futuras:** expresiones como *"Me pagan cuarenta y ocho mil el 6 de enero"* sugieren automáticamente guardar como **movimiento proyectado**.
- **Compatibilidad de Web Speech API:**
  - Soportada en **Google Chrome**, **Microsoft Edge** y **Safari** (desktop e iOS/Android). En Firefox u otros navegadores sin soporte, la app cambia automáticamente al **Modo texto / simulador de dictado** con frases de ejemplo clicables.
  - Intenta `es-HN` y realiza fallback automático a `es-MX`, `es-419` y `es-ES` tanto ante `language-not-supported` como ante errores `network` de subetiqueta regional; además detecta reconocimiento local en el dispositivo (`processLocally`) cuando el navegador lo soporta.
  - **Nota sobre error `network` en Brave / Edge / VPN:** Brave bloquea el servidor de voz en la nube de Google por privacidad y devuelve `network` al llamar a `SpeechRecognition`. Moni diagnostica el motivo exacto, ofrece reintentar con `es-ES`, instalar paquete de voz local si está disponible, o usar el **Modo texto** junto con el dictado nativo de Windows (`Win + H`) en cualquier navegador.
- **Cómo probar el micrófono en celular (red local):**
  - Los navegadores exigen **contexto seguro (`HTTPS` o `localhost`)** para usar `SpeechRecognition`. Para probar desde un teléfono en tu LAN, expón `http://localhost:3000` mediante un túnel HTTPS (por ejemplo, `cloudflared tunnel --url http://localhost:3000` o `ngrok http 3000`) o usa el **Modo texto / simulador** sin HTTPS.

---

## Recordatorios in-app de tarjetas de crédito

- Cada tarjeta permite configurar **descripción/notas** (hasta 280 caracteres), **día de corte (1–31)**, **día límite de pago (1–31)**, **días de anticipación** (por defecto `5, 3, 1`, configurable por tarjeta o globalmente) y si avisar corte, pago o ambos.
- El cálculo de próximas fechas (`src/domain/finance/card-cycle.ts`) maneja meses cortos (`31` en abril → `30`, febrero → `28` o `29` en bisiesto), cruce de diciembre a enero y pagos al mes siguiente cuando `paymentDueDay <= statementDay`.
- **Regla de "Vencido" (MVP sin historial de estados de cuenta):** una tarjeta con recordatorios de pago activados se marca **Vencido** cuando su fecha límite de pago más reciente ya pasó dentro del ciclo actual, la tarjeta **tiene deuda > 0** en `HNL` o `USD`, y **no existe un movimiento `PAGO_TARJETA` activo registrado desde esa fecha límite**.
- **Supresión automática:** si la deuda es `0` (o saldo a favor) en ambas monedas, nunca se marca como "Vencido" ni "Pago próximo" (se muestra "Al día"). Los recordatorios de corte pueden seguir mostrándose si están activados.
- **Notificaciones in-app:** widget en el Dashboard, badges por tarjeta y un toast (Sonner) al abrir la app que se muestra como máximo una vez al día por evento (persistido en `localStorage`, sin servidores push ni correo).

---

## Tema claro, oscuro y sistema

- Implementado con **next-themes** (`attribute="class"`, `defaultTheme="system"`, `enableSystem`) y tokens CSS de shadcn/ui en `:root` y `.dark`.
- Accesible desde el selector en el **encabezado**, en el **sidebar** (desktop/tablet), en el menú **"Más"** (móvil) y en **Configuración → Apariencia**.
- La preferencia vive en `localStorage` del navegador (nunca en SQLite), evitando flash de tema incorrecto y desajustes de hidratación.

---

## Pruebas responsive (375 px, 768 px y 1280 px+)

1. Abre DevTools (`F12` → Toggle Device Toolbar).
2. Verifica **375 × 812 px (móvil)**: barra de navegación inferior, botón flotante de micrófono sobre la barra inferior, menú "Más" con selector de tema, tablas de movimientos convertidas en tarjetas compactas y sin scroll horizontal.
3. Verifica **768 × 1024 px (tablet)**: sidebar compacto colapsable, KPIs en 2 columnas y gráficas responsive.
4. Verifica **1280 × 800 px+ (desktop)**: sidebar completo colapsable, 4 KPIs en fila, 4 gráficas en cuadrícula 2×2, tabla completa de movimientos y Hoja de posición en dos columnas estilo cuaderno.
5. Repite cambiando entre **Claro** y **Oscuro** comprobando el contraste de gráficas, badges de recordatorios y montos negativos.

---

## Privacidad de los datos semilla y fecha de referencia

- Todos los saldos, deudas, transacciones y descripciones sembrados en `prisma/seed.ts` son **100 % ficticios** y realistas para Honduras; únicamente reproducen la estructura conceptual del cuaderno (cuentas de ahorro, efectivo, puntos, tarjetas bimoneda e ingresos esperados).
- Por defecto la semilla y el reloj usan la fecha actual en zona horaria `America/Tegucigalpa`. Si deseas fijar una fecha de referencia específica para una demo reproducible (por ejemplo, `2026-12-26`), define `MONI_REFERENCE_DATE="2026-12-26"` en `.env` y ejecuta `pnpm db:reset`.

---

## Limitaciones y trabajo futuro

- **Parser LLM opcional:** `LlmVoiceParserAdapter` está implementado como stub detrás del puerto `VoiceCommandParserAdapter` con validación estricta en Zod y fallback automático al parser determinístico cuando no hay `MONI_LLM_API_KEY`.
- **Sin autenticación ni sincronización bancaria:** diseñado como MVP demo local de un solo usuario.
- **Sin reglas bancarias no solicitadas:** no calcula intereses moratorios, comisiones, pagos mínimos ni estados de cuenta históricos cerrados.

---

## Guion de demo (5 a 7 minutos)

1. **Dashboard y posición neta (1 min):** muestra los 7 KPIs (liquidez, deuda bimoneda L + $, posición neta, proyectado, ingresos/gastos/flujo del período), las 4 gráficas y cambia entre vista mensual y atajos de rango (ej. *Este año* para ver la agrupación por mes).
2. **Hoja de posición estilo cuaderno (1 min):** abre `/posicion`, muestra las columnas Disponible vs Tarjetas (`L` y `$`), el subtotal convertido entre paréntesis, el toggle de *Incluir puntos* y el cambio de fecha objetivo.
3. **Registro inteligente por voz (1.5 min):** pulsa **Dictar movimiento** (`Alt+V` o el botón flotante de micrófono en móvil). Usa el micrófono o toca las frases de ejemplo en *Modo texto*:
   - `"Gasté 500 lempiras en gasolina con la tarjeta BAC1"` → confianza alta, confirma en un toque.
   - `"Me pagan cuarenta y ocho mil el 6 de enero"` → propone automáticamente guardarlo como **proyectado**.
4. **Tarjetas bimoneda, recordatorios y pago sin doble conteo (1.5 min):** abre `/tarjetas`, enseña las tarjetas con descripción, próximo corte/pago, una tarjeta vencida con saldo (`FIC1`), una tarjeta con saldo 0 sin alerta de vencida (`FIC2`), y edita días de corte para ver la vista previa en vivo. Pulsa **Pagar tarjeta** y comprueba en el Dashboard que el gasto del período no aumentó.
5. **Proyección, tema y bitácora (1 min):** en `/proyeccion` confirma el proyectado vencido (ENEE) y observa que no puede confirmarse dos veces. Cambia el tema **Claro ↔ Oscuro** desde el toggle del encabezado y cierra en `/auditoria` pulsando **Verificar integridad** para mostrar la cadena SHA-256 íntegra con los textos dictados por voz.

---

## Referencias técnicas

- MDN, Web Speech API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API
- MDN, SpeechRecognition: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
- shadcn/ui, Chart: https://ui.shadcn.com/docs/components/chart
- Recharts: https://recharts.org/
- Next.js, App Router: https://nextjs.org/docs/app
- Prisma con SQLite: https://www.prisma.io/docs/orm/overview/databases/sqlite
- Vitest: https://vitest.dev/
- next-themes: https://github.com/pacocoursey/next-themes
- shadcn/ui, Dark mode (Next.js): https://ui.shadcn.com/docs/dark-mode/next
- Banco Central de Honduras, tipo de cambio: https://www.bch.hn/
