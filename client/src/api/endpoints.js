import { api, downloadFromApi, buildQuery } from './client';

export const dashboardApi = {
  get: () => api.get('/api/dashboard'),
};

export const categoryApi = {
  list: () => api.get('/api/categories'),
  create: (data) => api.post('/api/categories', data),
  update: (id, data) => api.put(`/api/categories/${id}`, data),
  remove: (id) => api.remove(`/api/categories/${id}`),
};

export const serviceApi = {
  list: (params = {}) => api.getWithParams('/api/services', params),
  get: (id) => api.get(`/api/services/${id}`),
  createForm: (formData) => api.postForm('/api/services', formData),
  updateForm: (id, formData) => api.putForm(`/api/services/${id}`, formData),
  updateStatus: (id, status) => api.patch(`/api/services/${id}/status`, { status }),
  remove: (id) => api.remove(`/api/services/${id}`),
};

export const advertisementApi = {
  list: (params = {}) => api.getWithParams('/api/advertisements', params),
  get: (id) => api.get(`/api/advertisements/${id}`),
  create: (data) => api.post('/api/advertisements', data),
  update: (id, data) => api.put(`/api/advertisements/${id}`, data),
  remove: (id) => api.remove(`/api/advertisements/${id}`),
};

export const enquiryApi = {
  list: (params = {}) => api.getWithParams('/api/enquiries', params),
  get: (id) => api.get(`/api/enquiries/${id}`),
  create: (data) => api.post('/api/enquiries', data),
  update: (id, data) => api.put(`/api/enquiries/${id}`, data),
  updateStatus: (id, status, extra = {}) => api.patch(`/api/enquiries/${id}/status`, { status, ...extra }),
  remove: (id) => api.remove(`/api/enquiries/${id}`),
  addFollowup: (id, data) => api.post(`/api/enquiries/${id}/followups`, data),
  removeFollowup: (id, fid) => api.remove(`/api/enquiries/${id}/followups/${fid}`),
  exportCsv: (params = {}) =>
    downloadFromApi(`/api/enquiries/export/csv${buildQuery(params)}`, 'enquiries.csv'),
};

export const customerApi = {
  list: (params = {}) => api.getWithParams('/api/customers', params),
  create: (data) => api.post('/api/customers', data),
  update: (id, data) => api.put(`/api/customers/${id}`, data),
  remove: (id) => api.remove(`/api/customers/${id}`),
  history: (id) => api.get(`/api/customers/${id}/history`),
};

export const quotationApi = {
  list: (params = {}) => api.getWithParams('/api/quotations', params),
  get: (id) => api.get(`/api/quotations/${id}`),
  create: (data) => api.post('/api/quotations', data),
  update: (id, data) => api.put(`/api/quotations/${id}`, data),
  updateStatus: (id, status) => api.patch(`/api/quotations/${id}/status`, { status }),
  remove: (id) => api.remove(`/api/quotations/${id}`),
  convertToJob: (id, data = {}) => api.post(`/api/quotations/${id}/convert-job`, data),
};

export const jobApi = {
  list: (params = {}) => api.getWithParams('/api/jobs', params),
  get: (id) => api.get(`/api/jobs/${id}`),
  create: (data) => api.post('/api/jobs', data),
  update: (id, data) => api.put(`/api/jobs/${id}`, data),
  patch: (id, data) => api.patch(`/api/jobs/${id}`, data),
  remove: (id) => api.remove(`/api/jobs/${id}`),
};

export const settingsApi = {
  get: () => api.get('/api/settings'),
  update: (data) => api.put('/api/settings', data),
  uploadLogo: (file) => {
    const fd = new FormData();
    fd.append('logo', file);
    return api.postForm('/api/settings/logo', fd);
  },
};

export const backupApi = {
  download: () => downloadFromApi('/api/backup/download', 'miruthika-erp-backup.json'),
  createLocal: () => api.post('/api/backup/local'),
  list: () => api.get('/api/backup/list'),
  restoreFile: (file) => {
    const fd = new FormData();
    fd.append('backup', file);
    return api.postForm('/api/backup/restore', fd);
  },
  restoreLocal: (name) => api.post('/api/backup/restore-local', { name }),
  clearAll: (data) => api.post('/api/backup/clear-all', data),
};
