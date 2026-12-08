from __future__ import annotations

import pandas as pd

QUEDA_DESVIOS = 1.5
DESVIO_MINIMO = 1.0
MINIMO_RESPOSTAS_BASE = 5


def inicio_da_semana(dia: pd.Timestamp) -> pd.Timestamp:
    dia = pd.Timestamp(dia).normalize()
    return dia - pd.Timedelta(days=dia.day_of_week)


def recuperacao_semanal(dias: pd.DataFrame, data_ref, semanas: int = 6, coluna: str = "recovery") -> pd.DataFrame:
    fim = pd.Timestamp(data_ref).normalize()
    ultima = inicio_da_semana(fim)
    inicios = [ultima - pd.Timedelta(weeks=n) for n in range(semanas - 1, -1, -1)]
    linhas = []
    for atleta_id, do_atleta in dias[dias["dia"] <= fim].groupby("atleta_id", sort=False):
        valores = do_atleta.set_index("dia")[coluna].dropna().astype(float).sort_index()
        atleta = do_atleta["atleta"].iloc[0]
        for semana in inicios:
            da_semana = valores[(valores.index >= semana) & (valores.index < semana + pd.Timedelta(days=7))]
            anteriores = valores[valores.index < semana]
            media = da_semana.mean() if len(da_semana) else float("nan")
            referencia = anteriores.mean() if len(anteriores) >= MINIMO_RESPOSTAS_BASE else float("nan")
            queda = False
            if len(da_semana) and len(anteriores) >= MINIMO_RESPOSTAS_BASE:
                desvio = max(anteriores.std(ddof=1), DESVIO_MINIMO)
                queda = bool(media < referencia - QUEDA_DESVIOS * desvio)
            linhas.append({
                "atleta_id": atleta_id, "atleta": atleta, "semana": semana,
                "media": media, "respostas": int(len(da_semana)),
                "referencia": referencia, "queda": queda,
            })
    return pd.DataFrame(linhas, columns=["atleta_id", "atleta", "semana", "media", "respostas", "referencia", "queda"])
