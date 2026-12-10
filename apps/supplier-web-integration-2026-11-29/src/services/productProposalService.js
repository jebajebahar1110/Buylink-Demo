import { apiRequest } from './apiClient.js';

const path = '/supplier/product-proposals';

export function productProposalApi(token, options = {}) {
  const request = (suffix, method, body) => apiRequest(path + suffix, { token, ...options, method, body });
  const resource = id => '/' + encodeURIComponent(id);
  return {
    list: page => request('?page=' + page),
    lookups: () => request('/lookups'),
    detail: id => request(resource(id)),
    save: (id, body) => id == null ? request('', 'POST', body) : request(resource(id), 'PATCH', body),
    submit: id => request(resource(id) + '/submit', 'POST', {})
  };
}
