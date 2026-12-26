import { NextRequest, NextResponse } from "next/server";
import type { TransactionFilter } from "@/application/ports/repositories";
import { exportarMovimientosCsv } from "@/application/use-cases/transaction-use-cases";
import type {
  TransactionOrigin,
  TransactionStatus,
  TransactionType,
} from "@/domain/finance/transaction";
import type { Currency } from "@/domain/shared/money";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const filter: TransactionFilter = {
    fromDate: params.get("from") || undefined,
    toDate: params.get("to") || undefined,
    type: (params.get("type") as TransactionType | null) || undefined,
    accountId: params.get("accountId") || undefined,
    cardId: params.get("cardId") || undefined,
    categoryId: params.get("categoryId") || undefined,
    currency: (params.get("currency") as Currency | null) || undefined,
    origin: (params.get("origin") as TransactionOrigin | null) || undefined,
    status: (params.get("status") as TransactionStatus | null) || undefined,
    search: params.get("search") || undefined,
  };

  const csv = await exportarMovimientosCsv(getMoniDeps(), filter);
  const filename = `moni-movimientos-${filter.fromDate ?? "todos"}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
