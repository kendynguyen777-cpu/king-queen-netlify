import { getStore } from '@netlify/blobs';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });

function parseLocalAsVN(str) {
  if (!str) return 0;
  if (/[Zz]|[+-]\d{2}:?\d{2}$/.test(str)) {
    const t = Date.parse(str);
    return Number.isNaN(t) ? 0 : t;
  }
  const t = Date.parse(`${str}+07:00`);
  return Number.isNaN(t) ? 0 : t;
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const { voterId, kingId, queenId } = await req.json();
    if (!voterId || !kingId || !queenId) {
      return json(400, { error: 'Vui lòng chọn đủ 1 King và 1 Queen.' });
    }
    if (voterId === kingId || voterId === queenId) {
      return json(400, { error: 'Bạn không thể tự bầu cho chính mình.' });
    }

    const store = getStore('king-queen-store');
    const config = (await store.get('config', { type: 'json' })) || {};
    const now = Date.now();
    const openTs = parseLocalAsVN(config.openTime);
    const closeTs = parseLocalAsVN(config.closeTime);

    if ((openTs && now < openTs) || (closeTs && now >= closeTs)) {
      return json(400, { error: 'Hiện không nằm trong giai đoạn bầu chọn.' });
    }

    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const voter = registrants.find((r) => r.id === voterId);
    const king = registrants.find((r) => r.id === kingId && r.gender === 'Nam');
    const queen = registrants.find((r) => r.id === queenId && r.gender === 'Nữ');

    if (!voter || !king || !queen) {
      return json(400, { error: 'Thông tin người bầu hoặc ứng viên không hợp lệ.' });
    }

    const votes = (await store.get('votes', { type: 'json' })) || [];
    if (votes.some((v) => v.voterId === voterId)) {
      return json(409, { error: 'Bạn đã gửi phiếu bầu trước đó.' });
    }

    votes.push({ voterId, kingId, queenId, votedAt: now });
    await store.setJSON('votes', votes);

    const recentEvents = (await store.get('recentEvents', { type: 'json' })) || [];
    recentEvents.push(
      { eid: `e_${now}_k`, type: 'king', name: king.name, at: now },
      { eid: `e_${now}_q`, type: 'queen', name: queen.name, at: now + 400 }
    );
    await store.setJSON('recentEvents', recentEvents.slice(-60));

    return json(200, { ok: true });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi gửi phiếu bầu.' });
  }
};