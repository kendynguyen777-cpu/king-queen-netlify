import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore({ name: "bau-chon", consistency: "strong" });
  const b = await req.json();
  const secret = process.env.ADMIN_PASSWORD;
  const admin = Boolean(secret) && b.pass === secret;
  const cat = b.cat === "k" ? "k" : "q";

  const cfg = (await store.get("cfg", { type: "json" })) || { test: true, round: 1 };

  if (b.action === "vote") {
    if (!/^[\w-]{8,40}$/.test(b.voter)) return new Response("", { status: 400 });
    const { modified } = await store.setJSON(`vote/${cfg.round}/${cat}/${b.voter}`, b.cand, cfg.test ? {} : { onlyIfNew: true });
    if (!cfg.test && !modified) return new Response("", { status: 409 });
    return Response.json({});
  }
  if (b.action !== "list" && !admin) return new Response("", { status: 401 });

  if (b.action === "mode")
    await store.setJSON("cfg", { test: Boolean(b.test), round: b.test ? cfg.round : cfg.round + 1 });
  if (b.action === "add")
    for (const name of b.names)
      await store.setJSON(`cand/${crypto.randomUUID()}`, { name, cat });
  if (b.action === "del" && String(b.key).startsWith("cand/")) await store.delete(b.key);
  if (b.action !== "list") return Response.json({});

  const read = async (prefix) => {
    const { blobs } = await store.list({ prefix });
    return Promise.all(blobs.map(async ({ key }) => [key, await store.get(key, { type: "json" })]));
  };
  const cands = (await read("cand/")).map(([id, v]) => ({ ...v, id }));
  const votes = [];
  if (admin)
    for (const c of ["q", "k"])
      for (const [, cand] of await read(`vote/${cfg.round}/${c}/`)) votes.push({ [c]: cand });
  return Response.json({ cands, votes, cfg });
};

export const config = { path: "/api" };
