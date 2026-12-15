import { getStore } from '@netlify/blobs';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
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

export default async () => {
  try {
    const store = getStore('king-queen-store');
    const config = (await store.get('config', { type: 'json' })) || {
      openTime: '',
      closeTime: ''
    };
    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const votes = (await store.get('votes', { type: 'json' })) || [];
    const recentEvents = (await store.get('recentEvents', { type: 'json' })) || [];

    const now = Date.now();
    const openTs = parseLocalAsVN(config.openTime);
    const closeTs = parseLocalAsVN(config.closeTime);

    let phase = 'waiting_open';
    if (openTs && now < openTs) {
      phase = 'waiting_open';
    } else if (closeTs && now >= closeTs) {
      phase = 'closed';
    } else if (openTs && now >= openTs) {
      phase = 'voting';
    } else {
      phase = 'waiting_open';
    }

    const kingCandidates = registrants
      .filter((r) => r.gender === 'Nam')
      .map((r) => ({ id: r.id, name: r.name, gender: r.gender }));

    const queenCandidates = registrants
      .filter((r) => r.gender === 'Nữ')
      .map((r) => ({ id: r.id, name: r.name, gender: r.gender }));

    let results = null;
    if (phase === 'closed') {
      const kingCounts = {};
      const queenCounts = {};
      kingCandidates.forEach((c) => (kingCounts[c.id] = 0));
      queenCandidates.forEach((c) => (queenCounts[c.id] = 0));

      votes.forEach((v) => {
        if (v.kingId && kingCounts[v.kingId] !== undefined) kingCounts[v.kingId] += 1;
        if (v.queenId && queenCounts[v.queenId] !== undefined) queenCounts[v.queenId] += 1;
      });

      const kings = kingCandidates
        .map((c) => ({ ...c, count: kingCounts[c.id] || 0 }))
        .sort((a, b) => b.count - a.count);

      const queens = queenCandidates
        .map((c) => ({ ...c, count: queenCounts[c.id] || 0 }))
        .sort((a, b) => b.count - a.count);

      const maxKing = kings.length ? kings[0].count : 0;
      const maxQueen = queens.length ? queens[0].count : 0;

      results = {
        totalVotes: votes.length,
        kings,
        queens,
        kingWinners: maxKing > 0 ? kings.filter((x) => x.count === maxKing) : kings.slice(0, 1),
        queenWinners: maxQueen > 0 ? queens.filter((x) => x.count === maxQueen) : queens.slice(0, 1)
      };
    }

    return json(200, {
      now,
      phase,
      openTime: config.openTime || '',
      closeTime: config.closeTime || '',
      openTs,
      closeTs,
      registrantCount: registrants.length,
      voteCount: votes.length,
      kingCandidates: phase === 'voting' ? kingCandidates : [],
      queenCandidates: phase === 'voting' ? queenCandidates : [],
      recentEvents: phase === 'voting' ? recentEvents.slice(-25) : [],
      results
    });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi đọc trạng thái hệ thống.' });
  }
};