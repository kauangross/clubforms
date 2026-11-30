"""Leitura dos dados do ClubForms no PostgreSQL (somente leitura)."""
from __future__ import annotations

import os
from datetime import date
from pathlib import Path

import pandas as pd

FUSO = "America/Sao_Paulo"

_PERIODO = """
  AND r.submitted_at >= (%(inicio)s::date)::timestamp AT TIME ZONE %(fuso)s
  AND r.submitted_at < ((%(fim)s::date + 1)::timestamp AT TIME ZONE %(fuso)s)
  AND (%(atleta)s::uuid IS NULL OR r.atleta_id = %(atleta)s::uuid)
"""

CONSULTA_RESPOSTAS = """
SELECT r.id::text AS resposta_id, r.atleta_id::text AS atleta_id, a.nome AS atleta,
       r.submitted_at AS enviado_em,
       (r.submitted_at AT TIME ZONE %(fuso)s)::date AS dia,
       p.question_code, p.answer_value
FROM resposta_questionario r
JOIN atleta a ON a.id = r.atleta_id AND a.ativo
LEFT JOIN resposta_pergunta p ON p.resposta_id = r.id
WHERE r.deleted_at IS NULL
""" + _PERIODO

CONSULTA_DORES = """
SELECT d.resposta_id::text AS resposta_id, d.regiao_codigo, g.nome AS regiao,
       d.intensidade, d.descricao_outro
FROM resposta_dor d
JOIN regiao_corporal g ON g.codigo = d.regiao_codigo
JOIN resposta_questionario r ON r.id = d.resposta_id
JOIN atleta a ON a.id = r.atleta_id AND a.ativo
WHERE r.deleted_at IS NULL
""" + _PERIODO

CONSULTA_ATLETAS = "SELECT id::text AS atleta_id, nome AS atleta FROM atleta WHERE ativo ORDER BY nome"


def ler_env(arquivo: Path) -> None:
    """Carrega o .env do projeto sem sobrescrever variáveis já definidas (como o dotenv do Node)."""
    if not arquivo.exists():
        return
    for linha in arquivo.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, valor = linha.split("=", 1)
        valor = valor.strip().strip('"').strip("'")
        os.environ.setdefault(chave.strip(), valor)


def conectar():
    """Abre a conexão com o mesmo DATABASE_URL e DB_SSL usados pela aplicação."""
    try:
        import psycopg
    except ImportError as erro:
        raise SystemExit(
            "Faltam as dependências Python da análise (veja a seção 8 do README). "
            "Com o ambiente virtual ativado, rode: pip install -r analytics/requirements.txt"
        ) from erro
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL não definido. Confira o arquivo .env na raiz do projeto.")
    sslmode = "require" if os.environ.get("DB_SSL") == "true" else "disable"
    try:
        return psycopg.connect(url, sslmode=sslmode, connect_timeout=5)
    except psycopg.OperationalError as erro:
        raise SystemExit(
            f"Não foi possível conectar ao PostgreSQL: {erro}\n"
            "Confira DATABASE_URL no .env e se o banco está no ar (docker compose up -d --wait db)."
        ) from erro


def _consultar(conexao, sql: str, parametros: dict | None = None) -> pd.DataFrame:
    with conexao.cursor() as cursor:
        cursor.execute(sql, parametros or {})
        colunas = [c.name for c in cursor.description]
        return pd.DataFrame(cursor.fetchall(), columns=colunas)


def carregar(conexao, inicio: date, fim: date, atleta_id: str | None = None, fuso: str = FUSO):
    """Devolve (respostas, dores, atletas) do período [inicio, fim], em datas locais.

    respostas: uma linha por envio, com uma coluna por pergunta (recovery, stress...).
    atleta_id: quando informado, carrega só as respostas desse atleta.
    """
    parametros = {"inicio": inicio.isoformat(), "fim": fim.isoformat(), "fuso": fuso, "atleta": atleta_id}
    longo = _consultar(conexao, CONSULTA_RESPOSTAS, parametros)
    dores = _consultar(conexao, CONSULTA_DORES, parametros)
    atletas = _consultar(conexao, CONSULTA_ATLETAS)

    colunas_base = ["resposta_id", "atleta_id", "atleta", "enviado_em", "dia"]
    if longo.empty:
        respostas = pd.DataFrame(columns=colunas_base + ["recovery"])
    else:
        respostas = longo[colunas_base].drop_duplicates("resposta_id").set_index("resposta_id")
        perguntas = longo.dropna(subset=["question_code"])
        if not perguntas.empty:
            valores = perguntas.pivot(index="resposta_id", columns="question_code", values="answer_value")
            respostas = respostas.join(valores.apply(pd.to_numeric, errors="coerce"))
        respostas = respostas.reset_index()
    respostas["dia"] = pd.to_datetime(respostas["dia"])
    respostas["enviado_em"] = pd.to_datetime(respostas["enviado_em"], utc=True)
    if "recovery" not in respostas.columns:
        respostas["recovery"] = float("nan")

    if dores.empty:
        dores = pd.DataFrame(columns=["resposta_id", "regiao_codigo", "regiao", "intensidade", "descricao_outro"])
    dores["intensidade"] = pd.to_numeric(dores["intensidade"], errors="coerce")
    return respostas, dores, atletas
