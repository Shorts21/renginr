
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from './services/db';
import { AppState, AuditResponse, AuditStatus, ActionPlanStatus, AppNotification, CompanySettings } from './types';
import AuditDashboard from './components/AuditDashboard';
import DataImporter from './components/DataImporter';
import AuditWizard from './components/AuditWizard';
import SectorManager from './components/SectorManager';
import ActionPlanDashboard from './components/ActionPlanDashboard';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import LegalComplianceDashboard from './components/LegalComplianceDashboard';
import CompaniesList from './components/CompaniesList';
import { generateProfessionalPDF, generateInspectionHistoryPDF, generatePGRReport } from './services/pdfService';
import { generateIntelligentReport } from './services/geminiService';

import { 
  Shield, LayoutDashboard, FileText, ClipboardList, BarChart3, Settings, 
  Search, Bell, Download, LogOut, Loader2, Import, ListTodo,
  TrendingUp, AlertOctagon, CheckCircle2, Calendar, Filter, 
  ArrowRight, Activity, ChevronRight, Hash, UserCheck,
  FileSearch, PieChart as PieIcon, ShieldAlert, MapPin, List, Clock, Info, Zap, Menu, X,
  AlertTriangle, Check, Gavel, Scale, Pencil, Building2, Sparkles, ChevronDown
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Início', icon: LayoutDashboard },
  { id: 'companies', label: 'Empresas', icon: Building2 },
  { id: 'audit', label: 'Inspeções', icon: ClipboardList },
  { id: 'action-plan', label: 'Plano', icon: ListTodo },
  { id: 'compliance', label: 'Conformidade (GRO)', icon: Scale },
  { id: 'analiticos', label: 'Analytics', icon: BarChart3 },
  { id: 'history', label: 'Relatórios', icon: FileText }
];

const SECONDARY_MENU = [
  { id: 'sectors', label: 'Configurações', icon: Settings },
  { id: 'import', label: 'Importar', icon: Import }
];

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState | null>(null);
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [tempCompanyName, setTempCompanyName] = useState('');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [state, companyData] = await Promise.all([
        db.getState(),
        db.getCompanySettings()
      ]);
      setAppState(state);
      setCompany(companyData);
      if (companyData) setTempCompanyName(companyData.company_name);
      
      const newNotifications: AppNotification[] = [];
      const today = new Date();
      const nextWeek = new Date();
      nextWeek.setDate(today.getDate() + 7);

      state.planosAcao.forEach(plan => {
        if (plan.status !== ActionPlanStatus.CONCLUIDO) {
          const deadline = new Date(plan.prazo);
          const sector = state.setores.find(s => s.id === (state.auditorias.find(a => a.id === plan.auditId)?.setor_id))?.nome || 'Setor N/A';
          
          if (deadline < today) {
            newNotifications.push({
              id: `overdue-${plan.id}`,
              type: 'overdue',
              title: 'Tarefa Atrasada',
              message: `A ação para "${plan.descricao.substring(0, 30)}..." em ${sector} expirou em ${deadline.toLocaleDateString()}.`,
              date: deadline.toISOString(),
              read: false
            });
          } else if (deadline <= nextWeek) {
            newNotifications.push({
              id: `upcoming-${plan.id}`,
              type: 'upcoming',
              title: 'Prazo Próximo',
              message: `Ação pendente em ${sector} vence em ${deadline.toLocaleDateString()}.`,
              date: deadline.toISOString(),
              read: false
            });
          }
        }
      });

      setNotifications(newNotifications);
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdateCompany = async () => {
    if (!company || !tempCompanyName.trim()) return;
    try {
      await db.updateCompanyName(company.id, tempCompanyName.trim());
      setCompany({ ...company, company_name: tempCompanyName.trim() });
      setIsEditingCompany(false);
    } catch (e) {
      alert("Erro ao atualizar nome da empresa.");
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleSaveAudit = async (respostas: AuditResponse[], setorId: string) => {
    setIsLoading(true);
    try {
      let totalWeight = 0;
      let earnedWeight = 0;
      respostas.forEach(r => {
        const item = appState?.itensReferencia.find(i => i.id === r.itemId);
        if (item && r.status !== AuditStatus.NAO_AVALIADO) {
          totalWeight += item.peso_risco;
          if (r.status === AuditStatus.SIM) earnedWeight += item.peso_risco;
        }
      });
      const complianceScore = totalWeight > 0 ? (earnedWeight / totalWeight) * 100 : 0;
      await db.addAudit({
        setorId,
        data: new Date().toISOString(),
        auditor: 'Fabiana Silva',
        conformidade: complianceScore,
        respostas: []
      }, respostas);
      await loadData();
      setActiveTab('dashboard');
    } catch (error) {
      alert("Erro ao salvar auditoria.");
    } finally {
      setIsLoading(false);
    }
  };

  const renderContent = () => {
    if (isLoading && !appState) return (
      <div className="flex flex-col items-center justify-center h-full space-y-4">
        <Loader2 className="animate-spin text-blue-600" size={40} />
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Sincronizando Plataforma...</p>
      </div>
    );
    if (!appState) return null;

    return (
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 h-full">
        {(() => {
          switch (activeTab) {
            case 'dashboard': return <AuditDashboard state={appState} onNavigate={setActiveTab} />;
            case 'companies': return <CompaniesList />;
            case 'action-plan': return <ActionPlanDashboard state={appState} />;
            case 'analiticos': return <AnalyticsDashboard state={appState} />;
            case 'compliance': return <LegalComplianceDashboard state={appState} onExportPGR={(cid) => generatePGRReport(cid)} />;
            case 'audit': return <AuditWizard state={appState} onSave={handleSaveAudit} />;
            case 'import': return <DataImporter onDataLoaded={loadData} />;
            case 'sectors': return <SectorManager state={appState} onRefresh={loadData} />;
            case 'history': return <ReportHistoryView state={appState} onExport={generateProfessionalPDF} />;
            default: return <AuditDashboard state={appState} onNavigate={setActiveTab} />;
          }
        })()}
      </div>
    );
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-[#F8FAFC] overflow-hidden select-none">
      
      {/* SIDEBAR DESKTOP */}
      <aside className="hidden md:flex flex-col w-[260px] bg-white border-r border-slate-100 py-8 px-6 justify-between flex-shrink-0 relative">
        <div className="space-y-10">
          <div className="flex flex-col gap-4 px-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-100">
                <Shield size={22} fill="currentColor" />
              </div>
              <div className="min-w-0">
                {isEditingCompany ? (
                  <div className="flex items-center gap-2">
                    <input 
                      value={tempCompanyName} 
                      onChange={e => setTempCompanyName(e.target.value)} 
                      onBlur={handleUpdateCompany}
                      autoFocus
                      className="text-xs font-black text-slate-900 border-b border-blue-600 outline-none w-full"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 group cursor-pointer" onClick={() => setIsEditingCompany(true)}>
                    <h1 className="text-sm font-black text-slate-900 tracking-tighter truncate uppercase">
                      {company?.company_name || 'RISK ENGINE'}
                    </h1>
                    <Pencil size={12} className="text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                )}
                <p className="text-[8px] font-black text-blue-600 uppercase tracking-widest leading-tight">Plataforma de Exposição Legal SST</p>
              </div>
            </div>
            
            <button 
              onClick={() => setShowNotificationPanel(!showNotificationPanel)}
              className="relative w-full flex items-center gap-3 px-4 py-3 text-slate-400 hover:text-blue-600 transition-colors bg-slate-50 rounded-2xl"
            >
              <Bell size={18} />
              <span className="text-[10px] font-black uppercase tracking-widest">Notificações</span>
              {unreadCount > 0 && (
                <span className="ml-auto w-5 h-5 bg-red-500 text-white text-[8px] font-black flex items-center justify-center rounded-full border-2 border-white">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          <nav className="space-y-1">
            <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest px-4 mb-3">Principal</p>
            {MENU_ITEMS.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all ${
                    isActive ? 'bg-blue-600 text-white shadow-xl shadow-blue-100' : 'text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <Icon size={18} />
                  <span className="text-sm font-bold">{item.label}</span>
                </button>
              );
            })}

            <div className="h-4" />
            <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest px-4 mb-3">Gestão</p>
            {SECONDARY_MENU.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all ${
                    isActive ? 'bg-slate-900 text-white shadow-xl' : 'text-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <Icon size={18} />
                  <span className="text-sm font-bold">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="bg-slate-50 p-4 rounded-3xl flex items-center gap-3">
          <img src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=100&h=100&auto=format&fit=crop" className="w-8 h-8 rounded-xl object-cover" />
          <div className="min-w-0">
            <p className="text-xs font-black text-slate-900 truncate leading-none mb-1">Fabiana Silva</p>
            <p className="text-[9px] font-black text-slate-400 uppercase">HSE Director</p>
          </div>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <header className="md:hidden flex items-center justify-between h-16 px-6 bg-white/80 backdrop-blur-md border-b border-slate-50 flex-shrink-0 z-50">
        <div className="flex items-center gap-2">
           <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white">
              <Shield size={16} fill="currentColor" />
           </div>
           <h2 className="text-[10px] font-black text-slate-900 tracking-tighter uppercase truncate max-w-[120px]">
             {company?.company_name || 'RISK ENGINE'}
           </h2>
        </div>
        <div className="flex items-center gap-3">
           <button onClick={() => setShowNotificationPanel(!showNotificationPanel)} className="relative p-2 text-slate-400">
             <Bell size={18} />
             {unreadCount > 0 && (
               <span className="absolute top-1 right-1 w-3 h-3 bg-red-500 text-white text-[7px] font-black flex items-center justify-center rounded-full">
                 {unreadCount}
               </span>
             )}
           </button>
           <button onClick={() => setActiveTab('sectors')} className="p-2 text-slate-400 hover:text-slate-900"><Settings size={18} /></button>
           <div className="w-8 h-8 rounded-xl overflow-hidden bg-slate-100 border border-slate-50">
             <img src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=100&h=100&auto=format&fit=crop" />
           </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="flex-grow overflow-y-auto custom-scrollbar p-5 md:p-10 pb-24 md:pb-10 relative bg-[#F8FAFC]">
        <div className="max-w-[1400px] mx-auto h-full">
          {renderContent()}
        </div>
      </main>

      {/* NOTIFICATION PANEL */}
      {showNotificationPanel && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowNotificationPanel(false)} />
          <div className="bg-white w-full md:max-w-md h-full relative z-10 shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col">
            <div className="p-6 md:p-8 border-b flex items-center justify-between flex-shrink-0">
               <div>
                 <h3 className="text-lg font-black text-slate-900 uppercase tracking-tighter">Centro de Notificações</h3>
                 <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Alertas e Prazos Operacionais</p>
               </div>
               <button onClick={() => setShowNotificationPanel(false)} className="p-2 text-slate-400 hover:text-slate-900"><X size={20} /></button>
            </div>
            
            <div className="flex-grow overflow-y-auto custom-scrollbar p-6">
               {notifications.length > 0 ? (
                 <div className="space-y-4">
                   <div className="flex justify-between items-center mb-6">
                     <span className="text-[9px] font-black text-slate-400 uppercase">{notifications.length} Alertas Ativos</span>
                     <button onClick={markAllAsRead} className="text-[9px] font-black text-blue-600 uppercase flex items-center gap-1 hover:underline">
                        <Check size={10} /> Marcar tudo como lido
                     </button>
                   </div>
                   {notifications.map(notif => (
                     <div 
                       key={notif.id} 
                       className={`p-4 rounded-2xl border ${notif.read ? 'bg-slate-50 border-slate-100 opacity-60' : 'bg-white border-slate-200 shadow-sm'} transition-all`}
                     >
                       <div className="flex items-start gap-3">
                         <div className={`p-2 rounded-xl shrink-0 ${notif.type === 'overdue' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>
                           {notif.type === 'overdue' ? <AlertOctagon size={16} /> : <Clock size={16} />}
                         </div>
                         <div className="min-w-0">
                           <h4 className="text-[11px] font-black text-slate-900 uppercase mb-1">{notif.title}</h4>
                           <p className="text-[11px] font-medium text-slate-500 leading-relaxed mb-2">{notif.message}</p>
                           <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest">
                             {new Date(notif.date).toLocaleDateString()}
                           </span>
                         </div>
                       </div>
                     </div>
                   ))}
                 </div>
               ) : (
                 <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                   <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center text-slate-200">
                      <Bell size={32} />
                   </div>
                   <p className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Nenhuma notificação pendente</p>
                 </div>
               )}
            </div>

            <div className="p-6 border-t bg-slate-50 flex-shrink-0">
               <button 
                 onClick={() => { setActiveTab('action-plan'); setShowNotificationPanel(false); }}
                 className="w-full py-4 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-600 transition-all flex items-center justify-center gap-3"
               >
                 <ListTodo size={18} /> Ir para Plano de Ação
               </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM NAVIGATION MOBILE */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-slate-100 flex justify-around items-center h-20 px-4 z-50 safe-area-bottom">
        {MENU_ITEMS.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center w-16 h-16 gap-1.5 transition-all ${
                isActive ? 'text-blue-600 scale-110' : 'text-slate-300'
              }`}
            >
              <Icon size={isActive ? 22 : 20} strokeWidth={isActive ? 2.5 : 2} />
              <span className={`text-[9px] font-black uppercase tracking-tight transition-all ${isActive ? 'opacity-100' : 'opacity-0 h-0 overflow-hidden'}`}>{item.label}</span>
              {isActive && <div className="w-1 h-1 bg-blue-600 rounded-full mt-0.5" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

// Componente Interno para Reaproveitar a Lógica de Relatórios na Aba Específica
const ReportHistoryView = ({ state, onExport }: { state: AppState, onExport: (state: AppState) => void }) => {
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [reportCompanyId, setReportCompanyId] = useState<string>('');
  const [companies, setCompanies] = useState<any[]>([]);

  useEffect(() => {
    db.getRegisteredCompanies().then(setCompanies);
  }, []);

  const handleGenerateAIReport = async () => {
    if (!reportCompanyId) {
      alert("Selecione uma empresa para gerar o relatório consolidado.");
      return;
    }
    setIsGenerating(true);
    try {
      const reportData = await db.getFullReportData(reportCompanyId);
      const report = await generateIntelligentReport(reportData);
      setAiReport(report);
    } catch (e) {
      console.error(e);
      alert("Erro ao gerar análise IA profissional.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="bg-white p-8 rounded-[32px] md:rounded-[40px] border border-slate-100 flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex-1">
          <span className="px-2 py-0.5 bg-slate-900 text-white text-[9px] font-black uppercase rounded mb-2 inline-block tracking-widest">RELATÓRIO TÉCNICO AVANÇADO</span>
          <h2 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tighter">Central de Documentos Legais</h2>
          
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
             <div className="relative flex-grow max-sm">
               <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
               <select 
                 value={reportCompanyId}
                 onChange={(e) => setReportCompanyId(e.target.value)}
                 className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-[10px] font-black uppercase outline-none focus:bg-white focus:ring-4 focus:ring-blue-500/5 transition-all appearance-none cursor-pointer"
               >
                 <option value="">Selecione a Unidade Corporativa...</option>
                 {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
               </select>
               <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 pointer-events-none" size={14} />
             </div>
             <button 
                onClick={handleGenerateAIReport}
                disabled={isGenerating || !reportCompanyId}
                className="px-8 py-3.5 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-slate-800 transition-all shadow-xl shadow-slate-100 active:scale-95 disabled:opacity-50"
              >
                {isGenerating ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} className="text-blue-400" />}
                Gerar Dossiê IA Profissional
              </button>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto self-end">
          <button 
            onClick={() => onExport(state)} 
            className="px-8 py-4 bg-blue-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-blue-700 transition-all shadow-xl shadow-blue-100 active:scale-95"
          >
            <Download size={20} /> Exportar Backup Técnico
          </button>
        </div>
      </div>

      {aiReport && (
        <div className="bg-[#0F172A] p-10 md:p-14 rounded-[40px] text-white shadow-2xl relative animate-in slide-in-from-top duration-500 border border-white/5">
           <div className="flex items-center gap-4 mb-10 border-b border-white/10 pb-6">
              <div className="p-4 bg-blue-600/20 text-blue-400 rounded-2xl"><Gavel size={28} /></div>
              <div>
                 <p className="text-[10px] font-black uppercase tracking-[4px] text-blue-400">Auditoria Técnica NR/GRO</p>
                 <h4 className="text-2xl font-black uppercase tracking-tighter">Relatório Técnico de Auditoria Legal</h4>
              </div>
              <button onClick={() => setAiReport(null)} className="ml-auto p-2 hover:bg-white/10 rounded-xl text-slate-500"><X size={20}/></button>
           </div>
           
           <div className="prose prose-invert max-w-none text-slate-300 text-sm md:text-base leading-relaxed space-y-4">
              {aiReport.split('\n').map((line, idx) => {
                if (line.startsWith('#')) return <h3 key={idx} className="text-xl font-black uppercase text-white tracking-tight mt-8 mb-4 border-l-4 border-blue-600 pl-4">{line.replace(/#/g, '').trim()}</h3>;
                if (line.startsWith('*')) return <li key={idx} className="ml-4 list-disc marker:text-blue-500 mb-1">{line.replace(/\*/g, '').trim()}</li>;
                if (line.match(/^\|.*\|$/)) {
                    // Renderização de tabela simples em texto para markdown (opcional, melhorado via CSS se necessário)
                    return <pre key={idx} className="bg-white/5 p-4 rounded-xl overflow-x-auto text-[10px]">{line}</pre>;
                }
                return <p key={idx}>{line}</p>;
              })}
           </div>
           
           <div className="mt-12 p-6 bg-white/5 rounded-3xl border border-white/10 flex items-center gap-4">
              <Info className="text-blue-400 shrink-0" size={24} />
              <p className="text-[10px] font-bold text-slate-400 uppercase leading-snug">
                Este parecer técnico consolidado foi gerado via Inteligência Artificial cruzando dados de multas simuladas, GRO e conformidade normativa. 
                Documento de uso executivo e consultivo para compliance trabalhista.
              </p>
           </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <ReportCard title="Relatório de Auditoria" date="Último Ciclo 2025" icon={<FileSearch className="text-blue-500" />} color="blue" />
        <ReportCard title="Demonstrativo de Riscos" date="Evolutivo Trimestral" icon={<ShieldAlert className="text-red-500" />} color="red" />
        <ReportCard title="Certificado de Conformidade" date="Válido até Dez/25" icon={<CheckCircle2 className="text-emerald-500" />} color="emerald" />
      </div>

      <div className="bg-white rounded-[32px] border border-slate-100 overflow-hidden shadow-sm">
        <div className="p-6 bg-slate-50 border-b flex items-center justify-between">
           <div className="flex items-center gap-3">
             <Clock size={18} className="text-slate-400" />
             <h4 className="text-[10px] font-black text-slate-900 uppercase">Histórico Recente de Inspeções</h4>
           </div>
           <button 
             onClick={() => generateInspectionHistoryPDF(state)}
             className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-[9px] font-black uppercase text-slate-600 hover:bg-slate-50 hover:border-blue-200 flex items-center gap-2 transition-all shadow-sm group active:scale-95"
           >
             <FileText size={14} className="text-blue-500 group-hover:scale-110 transition-transform" />
             Exportar Relatório
           </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50">
                <th className="px-6 py-4">Data</th>
                <th className="px-6 py-4">Setor</th>
                <th className="px-6 py-4 text-center">Conformidade</th>
                <th className="px-6 py-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {state.auditorias.slice(0, 8).map((audit, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 text-[11px] font-bold text-slate-500">{new Date(audit.data).toLocaleDateString()}</td>
                  <td className="px-6 py-4 text-[11px] font-black text-slate-900 uppercase truncate max-w-[150px]">
                    {state.setores.find(s => s.id === audit.setor_id)?.nome || 'Unidade N/A'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-16 h-1 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                        <div className={`h-full ${(audit.conformidade_ponderada || 0) >= 80 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: `${audit.conformidade_ponderada || 0}%` }} />
                      </div>
                      <span className={`text-[11px] font-black ${(audit.conformidade_ponderada || 0) >= 80 ? 'text-emerald-600' : 'text-red-600'}`}>{(audit.conformidade_ponderada || 0).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button className="p-2 text-slate-300 hover:text-blue-600 transition-all"><FileText size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const ReportCard = ({ title, date, icon, color }: any) => (
  <div className="bg-white p-6 rounded-[28px] border border-slate-100 shadow-sm hover:shadow-md transition-all flex items-center gap-5 group cursor-pointer">
    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl shrink-0 ${color === 'blue' ? 'bg-blue-50' : color === 'red' ? 'bg-red-50' : 'bg-emerald-50'}`}>
       {icon}
    </div>
    <div className="min-w-0">
      <h5 className="text-[11px] font-black text-slate-900 uppercase tracking-tight mb-1 truncate">{title}</h5>
      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{date}</p>
    </div>
  </div>
);

export default App;
