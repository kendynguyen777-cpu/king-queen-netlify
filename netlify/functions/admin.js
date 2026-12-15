import { getStore } from '@netlify/blobs';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });

const VALID_PASS = process.env.ADMIN_KEY || '123456';

export default async (req) => {
  const adminKey = req.headers.get('x-admin-key') || '';
  if (adminKey !== VALID_PASS) {
    return json(401, { error: 'Sai mật khẩu quản trị.' });
  }

  try {
    const store = getStore('king-queen-store');

    if (req.method === 'GET') {
      const config = (await store.get('config', { type: 'json' })) || {
        openTime: '',
        closeTime: '',
        emailDomain: ''
      };
      const registrants = (await store.get('registrants', { type: 'json' })) || [];
      const votes = (await store.get('votes', { type: 'json' })) || [];
      return json(200, { config, registrants, voteCount: votes.length });
    }

    if (req.method === 'POST') {
      const body = await req.json();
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

      if (action === 'clearAllRegistrants') {
        await store.setJSON('registrants', []);
        await store.setJSON('votes', []);
        await store.setJSON('recentEvents', []);
        return json(200, { ok: true });
      }

      if (action === 'resetVotes') {
        await store.setJSON('votes', []);
        await store.setJSON('recentEvents', []);
        return json(200, { ok: true });
      }

      return json(400, { error: 'Hành động không hợp lệ.' });
    }

    return json(405, { error: 'Method not allowed' });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi xử lý quản trị.' });
  }
};