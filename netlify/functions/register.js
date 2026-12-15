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

function toUpperNoAccent(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'D')
    .replace(/[^A-Za-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const payload = await req.json();
    const cleanName = toUpperNoAccent(payload.name || '');
    const gender = payload.gender === 'Nữ' ? 'Nữ' : payload.gender === 'Nam' ? 'Nam' : '';

    if (!cleanName || cleanName.split(' ').length < 2) {
      return json(400, { error: 'Vui lòng nhập đầy đủ họ và tên viết hoa không dấu.' });
    }
    if (!gender) {
      return json(400, { error: 'Vui lòng chọn giới tính.' });
    }

    const store = getStore('king-queen-store');
    const config = (await store.get('config', { type: 'json' })) || {};
    const now = Date.now();
    const openTs = parseLocalAsVN(config.openTime);

    if (openTs && now >= openTs) {
      return json(400, { error: 'Đã kết thúc giai đoạn check-in.' });
    }

    const registrants = (await store.get('registrants', { type: 'json' })) || [];
    const entry = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      gender,
      createdAt: now
    };

    registrants.push(entry);
    await store.setJSON('registrants', registrants);

    return json(200, { ok: true, id: entry.id, name: entry.name, gender: entry.gender });
  } catch (err) {
    return json(500, { error: err.message || 'Lỗi lưu check-in.' });
  }
};