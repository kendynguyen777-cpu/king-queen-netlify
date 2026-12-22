import { getStore } from "@netlify/blobs";

const ok = () => Response.json({});
const no = (status) => new Response("", { status });

export default async (req) => {
  const store = getStore({ name: "bau-chon", consistency: "strong" });
  let b;
  try {
    b = await req.json();
  } catch {
    return no(400);
  }
  const secret = process.env.ADMIN_PASSWORD;
  // Không đặt ADMIN_PASSWORD: ai có link /#admin đều vào được. Đặt ADMIN_PASSWORD để bắt buộc mật khẩu.
  const admin = secret ? b.pass === secret : true;
  const cat = b.cat === "k" ? "k" : "q";
  const cfg = (await store.get("cfg", { type: "json" })) || { test: true, round: 1 };
  const getCands = async () => (await store.get("cands", { type: "json" })) || [];
  const okVoter = (v) => /^[\w-]{8,40}$/.test(String(v));

  // Khách bỏ phiếu
  if (b.action === "vote") {
    const t = Date.now();
    if ((cfg.startAt && t < cfg.startAt) || (cfg.endAt && t > cfg.endAt)) return no(403);
    if (!okVoter(b.voter)) return no(400);
    const cs = await getCands();
    if (!cs.some((c) => c.id === b.cand && c.cat === cat)) return no(400);
    const { modified } = await store.setJSON(
      `vote/${cfg.round}/${cat}/${b.voter}`,
      { cand: b.cand, name: String(b.name || "").slice(0, 40) },
      cfg.test ? {} : { onlyIfNew: true },
    );
    if (!cfg.test && !modified) return no(409);
    return ok();
  }

  // Chỉ admin
  if (b.action === "login") return admin ? ok() : no(401);
  if (b.action !== "list" && !admin) return no(401);

  if (b.action === "mode") {
    await store.setJSON("cfg", { ...cfg, test: Boolean(b.test), round: b.test ? cfg.round : cfg.round + 1 });
    return ok();
  }
  if (b.action === "schedule") {
    await store.setJSON("cfg", { ...cfg, startAt: Number(b.startAt) || 0, endAt: Number(b.endAt) || 0 });
    return ok();
  }
  if (b.action === "add") {
    const cs = await getCands();
    for (const name of (Array.isArray(b.names) ? b.names : []).slice(0, 300)) {
      const n = String(name).trim().slice(0, 60);
      if (n) cs.push({ id: crypto.randomUUID(), name: n, cat });
    }
    await store.setJSON("cands", cs);
    return ok();
  }
  if (b.action === "del") {
    await store.setJSON("cands", (await getCands()).filter((c) => c.id !== b.key));
    return ok();
  }
  if (b.action !== "list") return no(400);

  // Danh sách: ứng viên, cấu hình, phiếu của chính khách, và phiếu (admin hoặc khi cần kết quả)
  const readVotes = async () => {
    const map = new Map();
    for (const c of ["q", "k"]) {
      for await (const page of store.list({ prefix: `vote/${cfg.round}/${c}/`, paginate: true })) {
        await Promise.all(
          page.blobs.map(async ({ key }) => {
            const v = await store.get(key, { type: "json" });
            const id = key.split("/").pop();
            const o = map.get(id) || { id, round: cfg.round };
            o[c] = v?.cand;
            if (v?.name) o.name = v.name;
            map.set(id, o);
          }),
        );
      }
    }
    return [...map.values()];
  };
  const publicVotes = async () => {
    const c = await store.get("vcache", { type: "json" });
    if (c && c.round === cfg.round && Date.now() - c.at < 8000) return c.votes;
    const votes = (await readVotes()).map(({ q, k, round }) => ({ q, k, round }));
    await store.setJSON("vcache", { round: cfg.round, at: Date.now(), votes });
    return votes;
  };

  const out = { cands: await getCands(), cfg, now: Date.now(), mine: {} };
  if (okVoter(b.voter)) {
    const [q, k] = await Promise.all(["q", "k"].map((c) => store.get(`vote/${cfg.round}/${c}/${b.voter}`, { type: "json" })));
    out.mine = { round: cfg.round, q: q?.cand, k: k?.cand, name: (q || k)?.name };
  }
  if (admin) out.votes = await readVotes();
  else if (b.results) out.votes = await publicVotes();
  return Response.json(out);
};

export const config = { path: "/api" };
