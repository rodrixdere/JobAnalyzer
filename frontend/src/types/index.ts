export interface ProjectItem {
  name: string
  description: string
  technologies: string[]
}

export interface EducationItem {
  degree: string
  institution: string
  year: number | null
}

export interface ProfileLinks {
  github: string | null
  linkedin: string | null
  portfolio: string | null
}

export interface Profile {
  id: string
  user_id: string
  raw_text: string
  full_name: string | null
  professional_title: string | null
  email: string | null
  skills: string[]
  experience: ExperienceItem[]
  projects: ProjectItem[]
  education: EducationItem[]
  languages: string[]
  links: ProfileLinks
  created_at: string
  updated_at: string
}

// Una version guardada del CV, aparte del perfil. El perfil es el CV base.
export interface Cv {
  id: string
  name: string
  full_name: string | null
  professional_title: string | null
  skills: string[]
  experience: ExperienceItem[]
  projects: ProjectItem[]
  education: EducationItem[]
  languages: string[]
  created_at: string
}

export interface CvListItem {
  id: string
  name: string
  professional_title: string | null
  skills: string[]
  created_at: string
}

export interface ExperienceItem {
  title: string
  company: string
  years: number
}

export type RequirementKind = 'must' | 'nice'
export type RequirementStatus = 'met' | 'partial' | 'missing'

export interface BreakdownItem {
  requirement: string
  kind: RequirementKind
  weight: number
  status: RequirementStatus
  evidence: string
  // Qué clase de requisito es y si entra o no al puntaje. La logística nunca
  // entra; la antigüedad solo si piden varios años y falta algo del resto.
  category: 'skill' | 'seniority' | 'logistics'
  years_required: number | null
  counts: boolean
}

export interface Analysis {
  id: string
  user_id: string
  job_title: string | null
  company: string | null
  job_text: string
  required_skills: string[]
  matching_skills: string[]
  missing_skills: string[]
  match_score: number
  summary: string
  breakdown: BreakdownItem[]
  strengths: string[]
  blockers: string[]
  source_url: string | null
  cv_id: string | null
  cv_name: string | null
  created_at: string
}

export interface AnalysisListItem {
  id: string
  job_title: string | null
  company: string | null
  match_score: number
  summary: string
  source_url: string | null
  cv_name: string | null
  created_at: string
}

export interface JobApplication {
  id: string
  user_id: string
  job_title: string
  company: string
  status: JobStatus
  type: JobType
  date_applied: string | null
  interview_date: string | null
  deadline: string | null
  keywords: string[]
  link: string | null
  notes: string | null
  analysis_id: string | null
  created_at: string
}

export type JobStatus = 'Inbox' | 'Applied' | 'Interview' | 'Offered' | 'Accepted' | 'Rejected'
export type JobType = 'Remote' | 'Hybrid' | 'On-site'

export interface User {
  id: string
  email: string
}

export interface AuthResponse {
  access_token: string
  token_type: string
}

export interface AdminUserResponse {
  id: string
  email: string
  is_active: boolean
  is_admin: boolean
  last_seen: string | null
  created_at: string
}
export interface HistoryAnalysis {
  id: string
  match_score: number
  cv_name: string | null
  created_at: string
}

export interface HistoryApplication {
  id: string
  status: JobStatus
  date_applied: string | null
}

export interface HistoryEntry {
  key: string
  job_title: string | null
  company: string | null
  source_url: string | null
  summary: string
  latest_score: number
  first_score: number
  best_score: number
  best_id: string
  best_cv_name: string | null
  delta: number
  analyses: HistoryAnalysis[]
  application: HistoryApplication | null
}
