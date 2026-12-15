import { getStore } from '@netlify/blobs';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body)
});

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const { voterId, kingId, queenId } = JSON.parse(event.body || '{}');
    if (!voterId || !kingId || !queenId) {
      return json(400, { error: 'Thiếu thông tin người bầu hoặc lựa chọn King/Queen.' });
    }
    if (voterId === kingId || voterId === queenId) {
      return json(400, { error: 'Bạn không thể tự bầu cho chính mình.' });
    }

    const store = getStore('king-queen-store');
    const config = (await store.get('config', { type: 'json' })) || {};
    const now = Date.now();
    const openTs = config.openTime ? Date.parse(config.openTime) : 0;
    const closeTs = config.closeTime ? Date.parse(config.closeTime) : 0;

    if ((openTs && now < openTs) || (closeTs && now >= closeTs)) {
      return json(400, { error: 'Hiện không nằm trong thời gian bầu chọn.' });
    }

    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const voter = registrants.find((r) => r.id === voterId);
    const king = registrants.find((r) => r.id === kingId && r.gender === 'Nam');
    const queen = registrants.find((r) => r.id === queenId && r.gender === 'Nữ');

    if (!voter || !king || !queen) {
      return json(400, { error: 'Thông tin ứng viên hoặc người bầu không hợp lệ.' });
    }

    const votes = (await store.get('votes', { type: 'json' })) || [];
    if (votes.some((v) => v.voterId === voterId)) {
      return json(409, { error: 'Bạn đã gửi phiếu bầu trước đó.' });
    }

    votes.push({
      voterId,
      kingId,
      queenId,
      votedAt: now
    });
    await store.setJSON('votes', votes);

    const recentEvents = (await store.get('recentEvents', { type: 'json' })) || [];
    const baseTs = now;
    recentEvents.push(
      { eid: `e_${baseTs}_k`, type: 'king', name: king.name, at: baseTs },
      { eid: `e_${baseTs}_q`, type: 'queen', name: queen.name, at: baseTs + 400 }
    );
    await store.setJSON('recentEvents', recentEvents.slice(-60));

    return json(200, { ok: true });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi gửi phiếu' });
  }
}