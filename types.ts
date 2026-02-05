
export enum AuditStatus {
  SIM = 'SIM',
  NAO = 'NAO',
  PENDENTE = 'PENDENTE',
  NAO_AVALIADO = 'NAO AVALIADO'
}

export enum ActionPlanStatus {
  PENDENTE = 'PENDENTE',
  EM_ANDAMENTO = 'EM ANDAMENTO',
  CONCLUIDO = 'CONCLUIDO',
  ATRASADO = 'ATRASADO'
}

export type CompanyNiche = string;

export type RiskLevel = 'BAIXO' | 'MEDIO' | 'ALTO' | 'CRITICO';

export interface CompanySettings {
  id: string;
  company_name: string;
  created_at?: string;
}

export interface AuditItem {
  id: string;
  categoria_nr: string;
  numero_item: string;
  descricao_item: string;
  nivel_risco: RiskLevel;
  peso_risco: number;
  fine_estimated?: number;
}

export interface AuditResponse {
  itemId: string;
  status: AuditStatus;
  observacao?: string;
  worker_exposure?: number;
}

export interface Audit {
  id: string;
  setor_id: string; 
  company_id: string;
  data: string;
  auditor: string;
  respostas: AuditResponse[];
  conformidade_ponderada: number;
  severidade_total: number;
}

export interface Sector {
  id: string;
  company_id: string;
  nome: string;
  responsavel: string;
}

export interface LegalComplianceSummary {
  nr_id: string;
  nr_label: string;
  score_ponderado: number;
  critical_items: number;
  estimated_penalty_min: number;
  estimated_penalty_max: number;
  trend: 'UP' | 'DOWN' | 'STABLE';
  status: 'ESTÁVEL' | 'ALERTA' | 'CRÍTICO';
}

export interface PredictionModel {
  inspection_probability: number;
  risk_factors: string[];
  suggested_priority: string[];
}

export interface AppNotification {
  id: string;
  type: 'overdue' | 'upcoming';
  title: string;
  message: string;
  date: string;
  read: boolean;
}

export interface AppState {
  setores: Sector[];
  auditorias: Audit[];
  planosAcao: any[];
  itensReferencia: AuditItem[];
  complianceLegal: LegalComplianceSummary[];
  previsoesIA: Record<string, PredictionModel>;
}
