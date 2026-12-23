export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || 'http://localhost:5000').replace(/\/+$/, '');
export const TOKEN_KEY = 'chat_token';
export const SESSION_EXPIRED = 'purlway:session-expired';

// Keep the current tab usable when a browser blocks persistent storage.
let volatileToken;
export function getToken() {
  if (volatileToken !== undefined) return volatileToken;
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function saveToken(value) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
    volatileToken = undefined;
  } catch {
    volatileToken = value;
  }
}

export const clearToken = () => saveToken('');

async function request(path, { token = '', body = undefined, method = body ? 'POST' : 'GET' }) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(SERVER_URL + '/api' + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store'
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      // An incorrect room password also returns 401. Only the session
      // middleware (or a rejected /me check) can invalidate the login.
      if (res.status === 401 && token && token === getToken() &&
          (data?.code === 'SESSION_EXPIRED' || path === '/me')) {
        window.dispatchEvent(new Event(SESSION_EXPIRED));
      }
      const message = data?.error || 'Purlway could not complete that request. Please try again.';
      throw Object.assign(new Error(message), { status: res.status });
    }
    return data;
  } catch (error) {
    if (error.status) throw error;
    throw new Error(controller.signal.aborted
      ? 'The server took too long to respond. Please try again.'
      : 'Cannot reach Purlway. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function authenticate(mode, username, password) {
  const data = await request(mode === 'register' ? '/auth/register' : '/auth/login', {
    body: { username, password }
  });
  if (!data.token || !data.username) throw new Error('Sign-in failed. Please try again.');
  saveToken(data.token);
  return data;
}

const roomPath = room => '/rooms/' + encodeURIComponent(room);
const historyPath = room => '/messages/' + encodeURIComponent(room);

export const fetchMe = token => request('/me', { token });
export const fetchHistory = (room, token) => request(historyPath(room), { token });
export const fetchCatchUp = (room, token, since) =>
  request(historyPath(room) + (since ? '?since=' + encodeURIComponent(since) : ''), { token });
export const fetchActivity = (room, token) =>
  request('/stats/activity?room=' + encodeURIComponent(room), { token });
export const fetchRooms = async token => (await request('/rooms', { token })).rooms;
export const createRoom = (name, password, token) => request('/rooms/create', { token, body: { name, password } });
export const joinRoom = (name, password, token) => request('/rooms/join', { token, body: { name, password } });
export const fetchMembers = (room, token) => request(roomPath(room) + '/members', { token });
export const addMember = (room, username, token) =>
  request(roomPath(room) + '/members', { token, body: { username } });
export const removeMember = (room, username, token) =>
  request(roomPath(room) + '/members/' + encodeURIComponent(username), { token, method: 'DELETE' });
export const leaveRoom = (room, token) => request(roomPath(room) + '/leave', { token, method: 'POST' });
