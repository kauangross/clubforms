"""Análise de um atleta para a página de histórico do painel (Python + Pandas).

O servidor Node chama este script ao abrir /admin/atletas/:id e recebe um JSON com:
- alertas: as cinco regras de dor nos últimos 14 dias (sinais.py);
- semanas_em_queda: semanas com recuperação bem abaixo do normal do atleta (recuperacao.py).

Uso manual (na raiz do projeto, com o ambiente virtual ativado):
    python3 analytics/historico.py --atleta <uuid> [--data AAAA-MM-DD]
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

try:
    import pandas as pd

    from dados import FUSO, carregar, conectar, ler_env
    from recuperacao import recuperacao_semanal
    from sinais import Parametros, calcular_sinais, respostas_do_dia
except ImportError as erro:  # Python sem as dependências instaladas
    print(
        f"Faltam as dependências Python da análise ({erro.name}). "
        "Com o ambiente virtual ativado, rode: pip install -r analytics/requirements.txt",
        file=sys.stderr,
    )
    sys.exit(3)

RAIZ = Path(__file__).resolve().parents[1]
SEMANAS = 5  # semanas avaliadas para a recuperação (cobre as 4 semanas da página)


def _data_iso(valor) -> str:
    return pd.Timestamp(valor).strftime("%Y-%m-%d")


def _numero(valor):
    """Número para o JSON; NaN vira null (JSON não aceita NaN)."""
    return None if pd.isna(valor) else round(float(valor), 2)


def _texto(valor):
    """Texto para o JSON. No Pandas 3, um campo vazio (ex.: a região do espalhamento) vira NaN."""
    return None if valor is None or (not isinstance(valor, str) and pd.isna(valor)) else str(valor)


def montar_resumo(respostas, dores, atleta_id: str, data_ref, params: Parametros = Parametros(), semanas: int = SEMANAS) -> dict:
    """Resultado da análise de um atleta, pronto para virar JSON."""
    alertas = calcular_sinais(respostas, dores, data_ref, params)
    alertas = alertas[alertas["atleta_id"] == atleta_id]
    dias = respostas_do_dia(respostas)
    semanal = recuperacao_semanal(dias[dias["atleta_id"] == atleta_id], data_ref, semanas=semanas)
    quedas = semanal[semanal["queda"]]
    return {
        "atleta_id": atleta_id,
        "data_referencia": _data_iso(data_ref),
        "janela_dias": params.janela_dias,
        "alertas": [
            {
                "regra": _texto(alerta.regra),
                "regiao_codigo": _texto(alerta.regiao_codigo),
                "regiao": _texto(alerta.regiao),
                "dia": _data_iso(alerta.dia),
                "detalhe": _texto(alerta.detalhe),
            }
            for alerta in alertas.itertuples(index=False)
        ],
        "semanas_em_queda": [
            {"semana": _data_iso(s.semana), "media": _numero(s.media), "referencia": _numero(s.referencia)}
            for s in quedas.itertuples(index=False)
        ],
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Alertas de dor e recuperação de um atleta, em JSON.")
    parser.add_argument("--atleta", required=True, help="id (UUID) do atleta")
    parser.add_argument("--data", help="data de referência AAAA-MM-DD (padrão: hoje no fuso do clube)")
    args = parser.parse_args(argv)
    try:
        data_ref = date.fromisoformat(args.data) if args.data else datetime.now(ZoneInfo(FUSO)).date()
    except ValueError:
        print("Data inválida. Use o formato AAAA-MM-DD.", file=sys.stderr)
        return 2

    params = Parametros()
    # Histórico extra para as regras olharem respostas anteriores à janela
    # e para a linha de base da recuperação.
    dias_historico = max(params.janela_dias + params.regiao_nova_dias + 7, 7 * SEMANAS + 28)
    ler_env(RAIZ / ".env")
    with conectar() as conexao:
        respostas, dores, _ = carregar(conexao, data_ref - timedelta(days=dias_historico), data_ref, atleta_id=args.atleta)

    resumo = montar_resumo(respostas, dores, args.atleta, data_ref, params)
    print(json.dumps(resumo, ensure_ascii=False, allow_nan=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
