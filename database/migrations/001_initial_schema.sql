CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS atleta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(120) NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT atleta_nome_nao_vazio CHECK (length(trim(nome)) > 0)
);

CREATE TABLE IF NOT EXISTS regiao_corporal (
    codigo VARCHAR(10) PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    tipo VARCHAR(20) NOT NULL DEFAULT 'regiao',
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT regiao_tipo_valido CHECK (tipo IN ('regiao', 'sem_dor', 'outro'))
);

CREATE TABLE IF NOT EXISTS resposta_questionario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    atleta_id UUID NOT NULL REFERENCES atleta(id) ON DELETE RESTRICT,
    questionnaire_version VARCHAR(20) NOT NULL DEFAULT '1.0.0',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS resposta_pergunta (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    resposta_id UUID NOT NULL REFERENCES resposta_questionario(id) ON DELETE RESTRICT,
    question_code VARCHAR(100) NOT NULL,
    answer_value JSONB NOT NULL,
    CONSTRAINT resposta_pergunta_unica UNIQUE (resposta_id, question_code)
);

CREATE TABLE IF NOT EXISTS resposta_dor (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    resposta_id UUID NOT NULL REFERENCES resposta_questionario(id) ON DELETE RESTRICT,
    regiao_codigo VARCHAR(10) NOT NULL REFERENCES regiao_corporal(codigo) ON DELETE RESTRICT,
    intensidade SMALLINT NULL,
    descricao_outro TEXT NULL,
    CONSTRAINT resposta_dor_unica UNIQUE (resposta_id, regiao_codigo),
    CONSTRAINT resposta_dor_intensidade_valida CHECK (
        (regiao_codigo = 'NONE' AND intensidade IS NULL AND descricao_outro IS NULL)
        OR
        (regiao_codigo = 'OTHER' AND intensidade BETWEEN 1 AND 10 AND NULLIF(TRIM(descricao_outro), '') IS NOT NULL)
        OR
        (regiao_codigo NOT IN ('NONE', 'OTHER') AND intensidade BETWEEN 1 AND 10 AND descricao_outro IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_resposta_questionario_atleta
    ON resposta_questionario(atleta_id);

CREATE INDEX IF NOT EXISTS idx_resposta_questionario_ativa
    ON resposta_questionario(submitted_at)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_resposta_pergunta_resposta
    ON resposta_pergunta(resposta_id);

CREATE INDEX IF NOT EXISTS idx_resposta_dor_resposta
    ON resposta_dor(resposta_id);

-- Garante que "NONE" (Sem dor) não possa coexistir com outra região no mesmo envio.
CREATE OR REPLACE FUNCTION validar_exclusividade_sem_dor()
RETURNS TRIGGER AS $$
DECLARE
    v_resposta_id UUID;
    v_tem_none BOOLEAN;
    v_tem_outra BOOLEAN;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_resposta_id := OLD.resposta_id;
    ELSE
        v_resposta_id := NEW.resposta_id;
    END IF;

    SELECT
        BOOL_OR(regiao_codigo = 'NONE'),
        BOOL_OR(regiao_codigo <> 'NONE')
    INTO v_tem_none, v_tem_outra
    FROM resposta_dor
    WHERE resposta_id = v_resposta_id;

    IF COALESCE(v_tem_none, FALSE) AND COALESCE(v_tem_outra, FALSE) THEN
        RAISE EXCEPTION 'A opção Sem dor não pode coexistir com outras regiões.'
            USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validar_exclusividade_sem_dor ON resposta_dor;
CREATE CONSTRAINT TRIGGER trg_validar_exclusividade_sem_dor
AFTER INSERT OR UPDATE OR DELETE ON resposta_dor
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validar_exclusividade_sem_dor();
