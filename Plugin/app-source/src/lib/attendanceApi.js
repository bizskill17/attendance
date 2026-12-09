const config = () => window.CZ_ATTENDANCE_CONFIG || {};

async function request(path, { method = 'GET', body } = {}) {
  const settings = config();
  try {
    const response = await fetch(`${settings.restUrl}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-WP-Nonce': settings.nonce || '',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { data: null, error: { message: result.message || 'The request could not be completed.', code: result.code || 'request_failed', status: response.status } };
    }
    if (result?.nonce) settings.nonce = result.nonce;
    return { data: result, error: null };
  } catch (error) {
    return { data: null, error: { message: error.message || 'Could not connect to the WordPress database service.', code: 'network_error' } };
  }
}

export const attendanceApi = {
  request,
  me: () => request('me'),
  login: (email, password) => request('login', { method: 'POST', body: { email, password } }),
  logout: () => request('logout', { method: 'POST', body: {} }),
  getData: () => request('data'),
  insert: (table, data) => request(`records/${table}`, { method: 'POST', body: data }),
  update: (table, id, data) => request(`records/${table}/${id}`, { method: 'PUT', body: data }),
  remove: (table, id) => request(`records/${table}/${id}`, { method: 'DELETE' }),
  saveSetting: (key, value) => request(`settings/${key}`, { method: 'POST', body: { value } }),
};
