import type { Profile, ExperienceItem, ProjectItem, EducationItem, ProfileLinks, AnalysisListItem, Analysis, JobApplication, AdminUserResponse, HistoryEntry, Cv, CvListItem } from '../types'

const BASE_URL = '/api'

function getToken(): string | null {
  return localStorage.getItem('token')
}

// Un 500 no devuelve JSON, así que res.json() falla y el usuario terminaba viendo
// "Error desconocido" para cualquier cosa. Mejor decir qué pasó de verdad.
async function errorMessage(res: Response): Promise<string> {
  const body = await res.json().catch(() => null)
  if (body?.detail) {
    return typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
  }
  if (res.status === 503) return 'El servidor no puede conectarse a la base de datos'
  if (res.status >= 500) return `Error del servidor (${res.status})`
  return `Error en la solicitud (${res.status})`
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()

  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  })

  if (res.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('No autorizado')
  }

  if (!res.ok) {
    throw new Error(await errorMessage(res))
  }

  if (res.status === 204) return null as T
  return res.json()
}

async function requestForm<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken()

  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  })

  if (res.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('No autorizado')
  }

  if (!res.ok) {
    throw new Error(await errorMessage(res))
  }

  return res.json()
}

export const authApi = {
  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string) =>
    request<{ access_token: string; token_type: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
}

export const profileApi = {
  get: () => request<Profile>('/profile/'),
  parseCV: (text: string) =>
    request<Profile>('/profile/parse-cv', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  uploadCV: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return requestForm<Profile>('/profile/upload-cv', formData)
  },
  update: (data: {
    full_name?: string
    professional_title?: string
    email?: string
    skills?: string[]
    experience?: ExperienceItem[]
    projects?: ProjectItem[]
    education?: EducationItem[]
    languages?: string[]
    links?: ProfileLinks
  }) =>
    request<Profile>('/profile/', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
}

// Los CVs guardados. cvId nulo en cualquier analisis significa el perfil.
export const cvsApi = {
  list: () => request<CvListItem[]>('/cvs/'),
  get: (id: string) => request<Cv>(`/cvs/${id}`),
  createFromText: (name: string, text: string) =>
    request<Cv>('/cvs/', {
      method: 'POST',
      body: JSON.stringify({ name, text }),
    }),
  upload: (file: File, name?: string) => {
    const formData = new FormData()
    formData.append('file', file)
    if (name) formData.append('name', name)
    return requestForm<Cv>('/cvs/upload', formData)
  },
  rename: (id: string, name: string) =>
    request<Cv>(`/cvs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),
  delete: (id: string) => request<null>(`/cvs/${id}`, { method: 'DELETE' }),
}

export const analysisApi = {
  list: () => request<AnalysisListItem[]>('/analysis/'),
  get: (id: string) => request<Analysis>(`/analysis/${id}`),
  create: (jobText: string, cvId?: string | null) =>
    request<Analysis>('/analysis/', {
      method: 'POST',
      body: JSON.stringify({ job_text: jobText, cv_id: cvId ?? null }),
    }),
  createFromUrl: (jobUrl: string, cvId?: string | null) =>
    request<Analysis>('/analysis/', {
      method: 'POST',
      body: JSON.stringify({ job_url: jobUrl, cv_id: cvId ?? null }),
    }),
  // La misma oferta contra otro CV. Queda en el mismo grupo del historial.
  reanalyze: (id: string, cvId: string | null) =>
    request<Analysis>(`/analysis/${id}/reanalyze`, {
      method: 'POST',
      body: JSON.stringify({ cv_id: cvId }),
    }),
  delete: (id: string) => request<null>(`/analysis/${id}`, { method: 'DELETE' }),
}

export const historyApi = {
  list: () => request<HistoryEntry[]>('/history/'),
  get: (analysisId: string) => request<HistoryEntry>(`/history/${analysisId}`),
}

export const trackerApi = {
  list: () => request<JobApplication[]>('/tracker/'),
  create: (data: Partial<JobApplication>) =>
    request<JobApplication>('/tracker/', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id: string, data: Partial<JobApplication>) =>
    request<JobApplication>(`/tracker/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  delete: (id: string) => request<null>(`/tracker/${id}`, { method: 'DELETE' }),
}

// Cada usuario analiza con su propia key de Groq. La key nunca vuelve entera:
// el backend devuelve solo si hay una y sus últimos 4 caracteres.
export interface GroqKeyEstado {
  configurada: boolean
  final: string | null
}

export const groqKeyApi = {
  get: () => request<GroqKeyEstado>('/profile/groq-key'),
  save: (api_key: string) =>
    request<GroqKeyEstado>('/profile/groq-key', {
      method: 'PUT',
      body: JSON.stringify({ api_key }),
    }),
  remove: () => request<GroqKeyEstado>('/profile/groq-key', { method: 'DELETE' }),
}
