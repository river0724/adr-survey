import { DurableObject } from "cloudflare:workers";

const VERSION_COUNT = 18;
const VISIT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class SurveyAllocator extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS assignments (
        sequence INTEGER PRIMARY KEY,
        visit_id TEXT NOT NULL UNIQUE
      )
    `);
  }

  assign(visitId) {
    const sequence = this.storage.transactionSync(() => {
      const [existing] = this.sql.exec(
        "SELECT sequence FROM assignments WHERE visit_id = ?",
        visitId
      ).toArray();

      if (existing) return existing.sequence;

      return this.sql.exec(
        "INSERT INTO assignments (visit_id) VALUES (?) RETURNING sequence",
        visitId
      ).one().sequence;
    });

    return ((sequence - 1) % VERSION_COUNT) + 1;
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/assign") {
      return new Response(null, { status: 404 });
    }

    const origin = request.headers.get("Origin");
    if (!origin || origin !== env.ALLOWED_ORIGIN) {
      return new Response(null, { status: 403 });
    }

    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
      "Vary": "Origin"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "POST") {
      return Response.json({ error: "method_not_allowed" }, {
        status: 405,
        headers: { ...headers, "Allow": "POST, OPTIONS" }
      });
    }

    const body = await request.json().catch(() => null);
    if (typeof body?.visitId !== "string" || !VISIT_ID_PATTERN.test(body.visitId)) {
      return Response.json({ error: "invalid_visit_id" }, { status: 400, headers });
    }

    try {
      const allocator = env.ALLOCATOR.getByName("adr-survey");
      const version = await allocator.assign(body.visitId);
      return Response.json({ version }, { headers });
    } catch {
      return Response.json({ error: "assignment_unavailable" }, { status: 503, headers });
    }
  }
};
