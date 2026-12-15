import { getStore } from '@netlify/blobs';

const json = (statusCode, body) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  },
  body: JSON.stringify(body)
});

export async function handler(event) {
  const adminKey = event.headers['x-admin-key'] || '';
  if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
    return json(401, { error: 'Sai mật khẩu quản trị ADMIN_KEY.' });
  }

  const store = getStore('king-queen-store');

  if (event.httpMethod === 'GET') {
    const config = (await store.get('config', { type: 'json' })) || {
      openTime: '',
      closeTime: '',
      emailDomain: ''
    };
    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const votes = (await store.get('votes', { type: 'json' })) || [];
    return json(200, { config, registrants, voteCount: votes.length });
  }

  if (event.httpMethod === 'POST') {
    const body = JSON.parse(event.body || '{}');
    const action = body.action;

    if (action === 'saveConfig') {
      const config = {
        openTime: body.openTime || '',
        closeTime: body.closeTime || '',
        emailDomain: (body.emailDomain || '').trim()
      };
      await store.setJSON('config', config);
      return json(200, { ok: true, config });
    }

    if (action === 'deleteRegistrant') {
      const registrants = (await store.get('registrants', { type: 'json' })) || [];
      const filtered = registrants.filter((r) => r.id !== body.id);
      await store.setJSON('registrants', filtered);
      return json(200, { ok: true, count: filtered.length });
    }

    if (action === 'resetVotes') {
      await store.setJSON('votes', []);
      await store.setJSON('recentEvents', []);
      return json(200, { ok: true });
    }

    return json(400, { error: 'Hành động không hợp lệ.' });
  }

  return json(405, { error: 'Method not allowed' });
}