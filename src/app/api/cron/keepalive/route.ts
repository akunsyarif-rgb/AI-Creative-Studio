import { Query } from "node-appwrite";
import { handleKeepalive } from "@/lib/api/keepalive";
import { adminTables } from "@/lib/appwrite/server";
import { TABLES } from "@/lib/appwrite/schema";

export const dynamic = "force-dynamic";

/** Called once a day by Vercel Cron (see vercel.json). Keeps the Appwrite project from being paused for inactivity. */
export async function GET(request: Request) {
  return handleKeepalive(request, {
    secret: process.env.CRON_SECRET,
    touch: async () => {
      const { tables, databaseId } = adminTables();
      await tables.listRows({ databaseId, tableId: TABLES.jobs, queries: [Query.limit(1)] });
    }
  });
}
