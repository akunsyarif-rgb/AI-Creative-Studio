import { describe, expect, it } from "vitest";
import { handleKeepalive } from "./keepalive";

const SECRET = "cron-secret-0123456789abcdef";
const req = (auth?: string) => new Request("http://localhost/api/cron/keepalive", { headers: auth ? { authorization: auth } : {} });
const counter = () => { const c = { n: 0 }; return { c, touch: async () => { c.n++; } }; };

describe("daily keepalive", () => {
  it("touches the database once for the right bearer secret", async () => {
    const { c, touch } = counter();
    const res = await handleKeepalive(req(`Bearer ${SECRET}`), { secret: SECRET, touch });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(c.n).toBe(1);
  });

  it("refuses without or with a wrong secret and never touches the database", async () => {
    const { c, touch } = counter();
    for (const auth of [undefined, "", "Bearer ", "Bearer wrong", `Bearer ${SECRET}x`, `Basic ${SECRET}`, SECRET]) {
      expect((await handleKeepalive(req(auth), { secret: SECRET, touch })).status, String(auth)).toBe(401);
    }
    expect(c.n).toBe(0);
  });

  it("fails closed when no (or a too short) secret is configured, even if the caller sends one", async () => {
    const { c, touch } = counter();
    expect((await handleKeepalive(req("Bearer "), { secret: undefined, touch })).status).toBe(503);
    expect((await handleKeepalive(req("Bearer short"), { secret: "short", touch })).status).toBe(503);
    expect((await handleKeepalive(req("Bearer undefined"), { secret: undefined, touch })).status).toBe(503);
    expect(c.n).toBe(0);
  });

  it("reports an unreachable database without leaking details", async () => {
    const res = await handleKeepalive(req(`Bearer ${SECRET}`), { secret: SECRET, touch: async () => { throw new Error("project_paused at https://x/secret-endpoint"); } });
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).toBe('{"ok":false,"error":"database_unreachable"}');
    expect(text).not.toContain("secret-endpoint");
  });
});
