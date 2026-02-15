import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'An error occurred'
    const errorCode = error.response?.data?.error || 'UNKNOWN_ERROR'
    const err = new Error(message)
    err.errorCode = errorCode
    err.status = error.response?.status
    return Promise.reject(err)
  }
)

export default api
