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
  const store = getStore('king-queen-backgrounds');

  if (event.httpMethod === 'GET') {
    try {
      const kingBg = (await store.get('kingBg', { type: 'text' })) || '';
      const queenBg = (await store.get('queenBg', { type: 'text' })) || '';
      return json(200, { kingBg, queenBg });
    } catch (err) {
      return json(500, { error: err.message });
    }
  }

  if (event.httpMethod === 'POST') {
    try {
      const adminKey = event.headers['x-admin-key'] || '';
      if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
        return json(401, { error: 'Sai mật khẩu quản trị ADMIN_KEY.' });
      }

      const { kingBg, queenBg } = JSON.parse(event.body || '{}');
      if (typeof kingBg === 'string' && kingBg.length > 0) {
        await store.set('kingBg', kingBg);
      }
      if (typeof queenBg === 'string' && queenBg.length > 0) {
        await store.set('queenBg', queenBg);
      }

      return json(200, { ok: true });
    } catch (err) {
      return json(500, { error: err.message || 'Lỗi lưu ảnh nền' });
    }
  }

  return json(405, { error: 'Method not allowed' });
}