import { scrape } from "@/lib/monitoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return scrape(request);
}
