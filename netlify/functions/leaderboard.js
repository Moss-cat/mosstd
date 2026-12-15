/* =========================================================
   Netlify Function：全球排行榜
   存储：Netlify Blobs（站点自带，无需额外数据库）
   前端请求 /api/leaderboard，由 netlify.toml 转发到这里
   ========================================================= */
const { getStore } = require('@netlify/blobs');

const STORE = 'chiptd';
const KEY = 'leaderboard-users';
const MAX_USERS = 500;
const MAX_ROWS = 100;

const clean = (s, n) => String(s == null ? '' : s).replace(/[\r\n\t]/g, ' ').trim().slice(0, n);

function num(v, def, min, max) {
  const n = Math.floor(Number(v));
  if (!isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}

/* 只接受约定字段，其余一律丢弃 */
function normalize(e) {
  return {
    id: clean(e && e.id, 40),
    name: clean(e && e.name, 12) || '无名玩家',
    progress: num(e && e.progress, 1, 1, 500),
    cleared: num(e && e.cleared, 0, 0, 500),
    rank: num(e && e.rank, 1000, 0, 99999),
    elite: num(e && e.elite, 0, 0, 500),
    updated: Date.now()
  };
}

function sortUsers(list) {
  return list.slice().sort((a, b) =>
    (b.progress || 0) - (a.progress || 0) ||
    (b.cleared || 0) - (a.cleared || 0) ||
    (b.rank || 0) - (a.rank || 0) ||
    (a.updated || 0) - (b.updated || 0));
}

function reply(code, obj) {
  return {
    statusCode: code,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    },
    body: JSON.stringify(obj)
  };
}

async function readUsers(store) {
  try {
    const d = await store.get(KEY, { type: 'json' });
    if (Array.isArray(d)) return d;
    if (d && Array.isArray(d.users)) return d.users;
  } catch (e) { /* 首次访问或存储未就绪 */ }
  return [];
}

exports.handler = async event => {
  const store = getStore(STORE);
  const users = await readUsers(store);

  if (event.httpMethod === 'GET') {
    return reply(200, { users: sortUsers(users).slice(0, MAX_ROWS) });
  }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'method not allowed' });

  let entry;
  try {
    entry = normalize(JSON.parse(event.body || '{}'));
  } catch (e) {
    return reply(400, { error: 'bad json' });
  }
  if (!entry.id) return reply(400, { error: 'missing id' });

  const i = users.findIndex(u => u && u.id === entry.id);
  if (i >= 0) {
    /* 换设备登录时进度只升不降，排位分以最新一次为准 */
    const old = users[i];
    users[i] = {
      id: entry.id,
      name: entry.name,
      progress: Math.max(old.progress || 1, entry.progress),
      cleared: Math.max(old.cleared || 0, entry.cleared),
      elite: Math.max(old.elite || 0, entry.elite),
      rank: entry.rank,
      updated: entry.updated
    };
  } else {
    users.push(entry);
  }

  if (users.length > MAX_USERS) {
    users.sort((a, b) => (a.updated || 0) - (b.updated || 0));
    users.splice(0, users.length - MAX_USERS);
  }

  await store.setJSON(KEY, users);
  return reply(200, { users: sortUsers(users).slice(0, MAX_ROWS) });
};
