function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      qs.append(key, value);
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch (_) {
      data = null;
    }
  }
  if (!response.ok) {
    const message = data?.message || `Request failed (HTTP ${response.status}).`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  return data;
}

async function request(path, { method = 'GET', body, formData } = {}) {
  const options = { method, headers: {} };
  if (formData) {
    options.body = formData; // browser sets multipart boundary automatically
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch (err) {
    throw new Error('Cannot connect to the local server. Please make sure the ERP server is running.');
  }
  return parseResponse(response);
}

export async function downloadFromApi(path, fallbackFilename = 'download') {
  let response;
  try {
    response = await fetch(path);
  } catch (_) {
    throw new Error('Cannot connect to the local server to download the file.');
  }
  if (!response.ok) {
    await parseResponse(response);
    return;
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const api = {
  get: (path) => request(path),
  getWithParams: (path, params) => request(`${path}${buildQuery(params)}`),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  remove: (path) => request(path, { method: 'DELETE' }),
  postForm: (path, formData) => request(path, { method: 'POST', formData }),
  putForm: (path, formData) => request(path, { method: 'PUT', formData }),
};

export { buildQuery };
