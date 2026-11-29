-- O jogador é identificado no formulário apenas pelo nome. Dois atletas ativos com o
-- mesmo nome ficariam indistinguíveis no campo de seleção, então o banco passa a impedir
-- isso (ignorando maiúsculas/minúsculas e espaços nas pontas).
-- Para homônimos reais, cadastre o nome de forma diferenciada, ex.: "Gabriel Silva (2005)".
-- Atletas desativados (ativo = FALSE) não entram na regra.

DO $$
DECLARE
    v_duplicados TEXT;
BEGIN
    SELECT string_agg(nome_normalizado, ', ' ORDER BY nome_normalizado)
    INTO v_duplicados
    FROM (
        SELECT lower(btrim(nome)) AS nome_normalizado
        FROM atleta
        WHERE ativo
        GROUP BY lower(btrim(nome))
        HAVING count(*) > 1
    ) duplicados;

    IF v_duplicados IS NOT NULL THEN
        RAISE EXCEPTION 'Há atletas ativos com nomes repetidos: %. Diferencie os nomes ou desative os duplicados antes de aplicar esta migração.', v_duplicados;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS atleta_nome_ativo_unico
    ON atleta (lower(btrim(nome)))
    WHERE ativo;
