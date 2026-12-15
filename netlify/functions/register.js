import { getStore } from '@netlify/blobs';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body)
});

function toUpperNoAccent(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, (m) => (m === 'Đ' ? 'D' : 'D'))
    .replace(/[^A-Za-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const payload = JSON.parse(event.body || '{}');
    const cleanName = toUpperNoAccent(payload.name || '');
    const gender = payload.gender === 'Nữ' ? 'Nữ' : payload.gender === 'Nam' ? 'Nam' : '';
    const email = (payload.email || '').trim().toLowerCase();

    if (!cleanName || cleanName.split(' ').length < 2) {
      return json(400, { error: 'Vui lòng nhập đầy đủ họ và tên viết hoa không dấu.' });
    }
    if (!gender) {
      return json(400, { error: 'Vui lòng chọn giới tính.' });
    }

    const store = getStore('king-queen-store');
    const config = (await store.get('config', { type: 'json' })) || {};
    const now = Date.now();
    const openTs = config.openTime ? Date.parse(config.openTime) : 0;

    if (openTs && now >= openTs) {
      return json(400, { error: 'Đã hết thời gian đăng ký.' });
    }

    if (config.emailDomain && email) {
      const domain = config.emailDomain.replace(/^@/, '').trim().toLowerCase();
      if (!email.endsWith('@' + domain)) {
        return json(400, { error: `Email phải thuộc tên miền @${domain}.` });
      }
    }

    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const entry = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      gender,
      email,
      createdAt: now
    };

    registrants.push(entry);
    await store.setJSON('registrants', registrants);

    return json(200, { ok: true, id: entry.id, name: entry.name, gender: entry.gender });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi đăng ký' });
  }
}