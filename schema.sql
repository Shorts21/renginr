
-- =========================================================
-- 1. LIMPEZA TOTAL (Para evitar conflitos de tipos)
-- =========================================================
DROP VIEW IF EXISTS vw_action_plan CASCADE;
DROP VIEW IF EXISTS vw_sector_items CASCADE;
DROP VIEW IF EXISTS vw_dashboard_ranking CASCADE;

DROP TABLE IF EXISTS audit_responses CASCADE;
DROP TABLE IF EXISTS ai_action_analysis CASCADE;
DROP TABLE IF EXISTS audits CASCADE;
DROP TABLE IF EXISTS sectors CASCADE;
DROP TABLE IF EXISTS audit_items CASCADE;
DROP TABLE IF EXISTS company_settings CASCADE;
DROP TABLE IF EXISTS companies CASCADE;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =========================================================
-- 2. ESTRUTURA DAS TABELAS
-- =========================================================
CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    niche TEXT NOT NULL DEFAULT 'AGRO',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE company_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name TEXT NOT NULL,
    niche TEXT DEFAULT 'AGRO',
    logo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE sectors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    responsavel TEXT DEFAULT 'Gestor Operacional',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE audit_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    categoria_nr TEXT NOT NULL,
    numero_item TEXT NOT NULL,
    descricao_item TEXT NOT NULL,
    nivel_risco TEXT DEFAULT 'MEDIO',
    peso_risco INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    setor_id UUID REFERENCES sectors(id) ON DELETE CASCADE NOT NULL,
    data TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    auditor TEXT NOT NULL DEFAULT 'Fabiana Silva',
    conformidade NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE audit_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    audit_id UUID REFERENCES audits(id) ON DELETE CASCADE NOT NULL,
    item_id UUID REFERENCES audit_items(id) ON DELETE CASCADE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('SIM', 'NAO', 'NAO AVALIADO')),
    observacao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE ai_action_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sector_id UUID REFERENCES sectors(id) ON DELETE CASCADE,
    item_id UUID REFERENCES audit_items(id) ON DELETE CASCADE,
    requisito TEXT,
    falhas INTEGER DEFAULT 1,
    causa_raiz TEXT,
    acao_corretiva TEXT,
    prioridade TEXT CHECK (prioridade IN ('BAIXA', 'MEDIA', 'ALTA')),
    status TEXT DEFAULT 'ABERTA',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =========================================================
-- 3. VIEWS (O QUE FAZ OS DADOS APARECEREM NO APP)
-- =========================================================
CREATE VIEW vw_dashboard_ranking AS
SELECT 
    s.id as sector_id,
    s.name as sector_name,
    COUNT(ar.id) as total_itens,
    SUM(CASE WHEN ar.status = 'NAO' THEN 1 ELSE 0 END) as total_nc,
    COALESCE(AVG(a.conformidade), 0) as conformidade,
    MAX(a.data) as ultima_inspecao
FROM sectors s
LEFT JOIN audits a ON s.id = a.setor_id
LEFT JOIN audit_responses ar ON a.id = ar.audit_id
GROUP BY s.id, s.name;

CREATE VIEW vw_sector_items AS
SELECT 
    a.setor_id,
    ai.id as item_id,
    ai.numero_item,
    ai.descricao_item,
    ai.categoria_nr,
    ar.status,
    ar.observacao,
    a.data as data_auditoria
FROM audit_responses ar
JOIN audits a ON ar.audit_id = a.id
JOIN audit_items ai ON ar.item_id = ai.id;

CREATE VIEW vw_action_plan AS
SELECT 
    aaa.sector_id as setor_id,
    ai.id as item_id,
    ai.numero_item,
    ai.descricao_item,
    ai.categoria_nr,
    aaa.prioridade,
    'CORRETIVA' as tipo_acao,
    aaa.status
FROM ai_action_analysis aaa
JOIN audit_items ai ON aaa.item_id = ai.id;

-- =========================================================
-- 4. DADOS DE EXEMPLO (SEED) - UUIDS 100% VÁLIDOS
-- =========================================================

-- IDs Fixos para Manutenção e Seed
-- Empresa: 11111111-1111-1111-1111-111111111111
-- Setor Manutenção: 22222222-2222-2222-2222-222222222222
-- Item 31.12.1: 33333333-3333-3333-3333-333333333333

INSERT INTO companies (id, name, niche) 
VALUES ('11111111-1111-1111-1111-111111111111', 'USINA MODELO NR-31', 'AGRO');

INSERT INTO company_settings (id, company_name, niche) 
VALUES ('00000000-0000-0000-0000-000000000000', 'USINA MODELO NR-31', 'AGRO');

INSERT INTO sectors (id, company_id, name, responsavel) VALUES 
('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'MANUTENÇÃO', 'Eng. Roberto Silva'),
('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'ALMOXARIFADO', 'Maria Oliveira');

INSERT INTO audit_items (id, categoria_nr, numero_item, descricao_item, nivel_risco, peso_risco) VALUES 
('33333333-3333-3333-3333-333333333333', 'NR-31 - MÁQUINAS', '31.12.1', 'As máquinas devem possuir dispositivos de segurança e proteções.', 'ALTO', 5),
('55555555-5555-5555-5555-555555555555', 'NR-31 - EPI', '31.20.1', 'O empregador deve fornecer EPIs adequados gratuitamente.', 'ALTO', 4);

INSERT INTO audits (id, company_id, setor_id, data, conformidade) VALUES 
('66666666-6666-6666-6666-666666666666', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', NOW(), 50.0);

-- Respostas da Auditoria (Alimenta o "Prontuário/Itens Auditados")
INSERT INTO audit_responses (audit_id, item_id, status, observacao) VALUES 
('66666666-6666-6666-6666-666666666666', '33333333-3333-3333-3333-333333333333', 'NAO', 'Prensa hidráulica sem sensor de presença na zona de perigo.'),
('66666666-6666-6666-6666-666666666666', '55555555-5555-5555-5555-555555555555', 'SIM', 'Todos os funcionários da oficina portavam botas e óculos.');

-- Análise de Ação (Alimenta a aba "Plano")
INSERT INTO ai_action_analysis (sector_id, item_id, requisito, causa_raiz, acao_corretiva, prioridade, status) VALUES 
('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'NR-31.12.1', 'Falta de investimento em segurança de máquinas legadas.', 'Instalar cortina de luz e botão de emergência duplo.', 'ALTA', 'ABERTA');
