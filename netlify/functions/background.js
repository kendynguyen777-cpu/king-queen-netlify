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
  try {
    const store = getStore('king-queen-backgrounds');

    if (req.method === 'GET') {
      const kingBg = (await store.get('kingBg', { type: 'text' })) || '';
      const queenBg = (await store.get('queenBg', { type: 'text' })) || '';
      return json(200, { kingBg, queenBg });
    }

    if (req.method === 'POST') {
      const adminKey = req.headers.get('x-admin-key') || '';
      if (adminKey !== VALID_PASS) {
        return json(401, { error: 'Sai mật khẩu quản trị.' });
      }

      const { kingBg, queenBg } = await req.json();
      if (typeof kingBg === 'string' && kingBg.length > 0) {
        await store.set('kingBg', kingBg);
      }
      if (typeof queenBg === 'string' && queenBg.length > 0) {
        await store.set('queenBg', queenBg);
      }
      return json(200, { ok: true });
    }

    return json(405, { error: 'Method not allowed' });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi lưu ảnh nền KV.' });
  }
};