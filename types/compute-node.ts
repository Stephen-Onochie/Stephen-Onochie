export type VaultFolder = 'SBS Digital LLC' | 'Endeavors' | 'Daily Summaries' | 'root' | string

export interface VaultNode {
  id: string
  title: string
  path: string | null
  folder: VaultFolder
  tags: string[]
  aliases: string[]
  updated: string | null
  degree: number
  ghost: boolean
}

export interface VaultEdge {
  source: string
  target: string
}

export interface VaultGraph {
  nodes: VaultNode[]
  edges: VaultEdge[]
  commitSha: string | null
  updatedAt: string
  repoUrl: string
}

export interface VaultNoteResponse {
  path: string
  title: string
  markdown: string
  tags: string[]
  updated: string | null
  htmlUrl: string
}

export interface VaultTokenStatus {
  configured: boolean
  source: 'settings' | 'env' | null
  hint: string | null
  savedAt: string | null
}

export interface AgentStatus {
  host_name: string
  key_hint: string | null
  key_created_at: string | null
  enabled: boolean
}

export interface MetricsFan {
  name: string
  rpm: number
}

export interface MetricsDisk {
  letter: string
  label?: string | null
  used_gb: number
  total_gb: number
  temp_c?: number | null
}

export interface MetricsPayload {
  recorded_at: string
  agent_version?: string
  uptime_s?: number
  cpu?: { name?: string; temp_c?: number | null; load_pct?: number | null }
  ram?: { used_gb: number; total_gb: number }
  gpu?: { name?: string; temp_c?: number | null; load_pct?: number | null; fan_rpm?: number | null }
  fans?: MetricsFan[]
  disks?: MetricsDisk[]
}

export interface NodeStatusRow {
  host_name: string
  received_at: string
  payload: MetricsPayload
}

export interface HistoryRow {
  bucket: string
  cpu_temp_c: number | null
  gpu_temp_c: number | null
  cpu_load_pct: number | null
  gpu_load_pct: number | null
  ram_used_pct: number | null
}

export type HistoryRange = '1h' | '24h' | '7d'
