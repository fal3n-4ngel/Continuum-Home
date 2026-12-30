import { NextResponse } from "next/server";
import { fetchLiveFxRates } from "@/lib/finance/currency";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await fetchLiveFxRates();
  return NextResponse.json(data);
}
