import axios from 'axios'

// Axios instance - saare API calls isi se jaate hain
// Vite proxy ki wajah se /api automatically localhost:8000 par jaata hai
const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Response interceptor - errors ko ek jagah handle karo
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Backend se aaya error message nikaalo, warna generic message
    let message = 'Something went wrong. Please try again.'

    if (error.response) {
      // Server ne response diya (4xx, 5xx)
      const detail = error.response.data?.detail
      if (typeof detail === 'string') {
        message = detail
      } else if (Array.isArray(detail)) {
        // FastAPI validation errors
        message = detail.map((d) => d.msg).join(', ')
      }
    } else if (error.code === 'ECONNABORTED') {
      message = 'Request timed out. Is the backend running?'
    } else if (error.request) {
      message = 'Cannot connect to server. Is the backend running on port 8000?'
    }

    return Promise.reject(new Error(message))
  }
)

// ===== API functions - har endpoint ke liye ek function =====

export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats'),
  getRecentLeads: (limit = 10) => api.get('/dashboard/recent', { params: { limit } }),
}

export const leadsApi = {
  list: (params = {}) => api.get('/leads', { params }),
  get: (id) => api.get(`/leads/${id}`),
  create: (data) => api.post('/leads', data),
  update: (id, data) => api.put(`/leads/${id}`, data),
  delete: (id) => api.delete(`/leads/${id}`),
  analyze: (id) => api.post(`/leads/${id}/analyze`, {}),
  syncHubspot: (id) => api.post(`/leads/${id}/sync-hubspot`, {}),
  notifyN8n: (id) => api.post(`/leads/${id}/notify-n8n`),
  getActivities: (id) => api.get(`/leads/${id}/activities`),
  addNote: (id, note, user = 'sales_rep') =>
    api.post(`/leads/${id}/notes`, null, { params: { note, user } }),
  getRecommendations: (id) => api.get(`/leads/${id}/recommendations`),
}

export const followUpsApi = {
  listAll: (params = {}) => api.get('/follow-ups', { params }),
  listForLead: (leadId) => api.get(`/leads/${leadId}/follow-ups`),
  create: (leadId, data) => api.post(`/leads/${leadId}/follow-ups`, data),
  update: (taskId, data) => api.put(`/follow-ups/${taskId}`, data),
}

export default api
