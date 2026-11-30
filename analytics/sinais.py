"""Sinais de dor por atleta, calculados com Pandas.

As regras contam respostas, isto é, dias em que o atleta respondeu o formulário,
e não dias do calendário. Se o atleta respondeu mais de uma vez no mesmo dia,
vale o último envio daquele dia.

Entradas (DataFrames):
- respostas: resposta_id, atleta_id, atleta, enviado_em, dia (data local, datetime64)
  e uma coluna por pergunta (ex.: recovery).
- dores: resposta_id, regiao_codigo, regiao, intensidade, descricao_outro.
  "Sem dor" chega como regiao_codigo NONE, sem intensidade.
"""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

SEM_DOR = "NONE"
OUTRO = "OTHER"

RECORRENCIA = "Recorrência"
PERSISTENCIA = "Persistência"
PIORA = "Piora"
INTENSIDADE = "Intensidade"
ESPALHAMENTO = "Espalhamento"

# Ordem usada para listar os alertas: os mais graves primeiro.
GRAVIDADE = {INTENSIDADE: 0, PIORA: 1, PERSISTENCIA: 2, ESPALHAMENTO: 3, RECORRENCIA: 4}

COLUNAS_ALERTAS = ["atleta_id", "atleta", "regra", "regiao_codigo", "regiao", "dia", "detalhe"]


@dataclass(frozen=True)
class Parametros:
    """Limites das regras. Os valores padrão são os combinados no plano do projeto."""

    janela_dias: int = 14            # alertas considerados: últimos N dias do calendário
    recorrencia_respostas: int = 7   # olha as últimas N respostas...
    recorrencia_minimo: int = 3      # ...e a região precisa aparecer em pelo menos N delas
    persistencia_minimo: int = 5     # região em N respostas seguidas
    piora_respostas: int = 3         # grau subindo em N respostas seguidas
    intensidade_minima: int = 7      # grau maior ou igual a N
    espalhamento_respostas: int = 3  # dentro de N respostas seguidas...
    espalhamento_minimo: int = 2     # ...surgem pelo menos N regiões novas
    regiao_nova_dias: int = 14       # "nova": não apareceu nos N dias anteriores


def ordem_regiao(codigo: str):
    """Ordem do catálogo do clube: 1 a 22, depois as letras, e "Outro" no fim."""
    if codigo == OUTRO:
        return (2, "")
    if codigo.isdigit():
        return (0, f"{int(codigo):04d}")
    return (1, codigo)


def respostas_do_dia(respostas: pd.DataFrame) -> pd.DataFrame:
    """Uma linha por atleta e dia: o último envio de cada dia."""
    ordenadas = respostas.sort_values(["atleta_id", "dia", "enviado_em"])
    return ordenadas.drop_duplicates(["atleta_id", "dia"], keep="last").reset_index(drop=True)


def dores_dos_dias(dias: pd.DataFrame, dores: pd.DataFrame) -> pd.DataFrame:
    """Dores dos envios que valem para cada dia, sem as linhas de "Sem dor"."""
    com_dor = dores[dores["regiao_codigo"] != SEM_DOR]
    return com_dor.merge(dias[["resposta_id", "atleta_id", "atleta", "dia"]], on="resposta_id", how="inner")


def rotulo_regiao(codigo: str, nome: str, descricao: object = None) -> str:
    if codigo == OUTRO and isinstance(descricao, str) and descricao.strip():
        return f"Outro: {descricao.strip()}"
    return nome


def _juntar(nomes) -> str:
    nomes = list(nomes)
    if len(nomes) <= 1:
        return "".join(nomes)
    return ", ".join(nomes[:-1]) + " e " + nomes[-1]


def calcular_sinais(respostas: pd.DataFrame, dores: pd.DataFrame, data_ref, params: Parametros = Parametros()) -> pd.DataFrame:
    """Aplica as cinco regras e devolve um alerta por (atleta, regra, região).

    Um alerta é devolvido se a regra valeu em algum dia respondido dentro da
    janela; a coluna "dia" é o último dia em que ela valeu.
    """
    fim = pd.Timestamp(data_ref).normalize()
    inicio = fim - pd.Timedelta(days=params.janela_dias - 1)
    dias = respostas_do_dia(respostas[respostas["dia"] <= fim])
    dor = dores_dos_dias(dias, dores)

    alertas: list[dict] = []
    for atleta_id, dias_atleta in dias.groupby("atleta_id", sort=False):
        dor_atleta = dor[dor["atleta_id"] == atleta_id]
        alertas.extend(_sinais_do_atleta(dias_atleta.sort_values("dia"), dor_atleta, inicio, fim, params))

    tabela = pd.DataFrame(alertas, columns=COLUNAS_ALERTAS)
    if tabela.empty:
        return tabela
    gravidade = tabela["regra"].map(GRAVIDADE)
    return (
        tabela.assign(_gravidade=gravidade)
        .sort_values(["_gravidade", "dia", "atleta"], ascending=[True, False, True])
        .drop(columns="_gravidade")
        .reset_index(drop=True)
    )


def _sinais_do_atleta(dias_atleta, dor_atleta, inicio, fim, p: Parametros) -> list[dict]:
    datas = pd.DatetimeIndex(dias_atleta["dia"])
    na_janela = pd.Series((datas >= inicio) & (datas <= fim), index=datas)
    if not na_janela.any():
        return []

    atleta_id = dias_atleta["atleta_id"].iloc[0]
    atleta = dias_atleta["atleta"].iloc[0]
    nomes = dict(zip(dor_atleta["regiao_codigo"], dor_atleta["regiao"]))
    alertas: list[dict] = []

    def registrar(regra, codigo, dia, detalhe, regiao=None):
        alertas.append({
            "atleta_id": atleta_id, "atleta": atleta, "regra": regra, "regiao_codigo": codigo,
            "regiao": regiao if regiao is not None else nomes.get(codigo, codigo),
            "dia": dia, "detalhe": detalhe,
        })

    def ultimo_dia(condicao: pd.Series):
        """Último dia respondido, dentro da janela, em que a condição valeu."""
        validos = condicao.fillna(False).astype(bool) & na_janela
        return validos[validos].index.max() if validos.any() else None

    # Grau por dia respondido (linhas) e região (colunas). "Outro" fica de fora das
    # regras que acompanham a região no tempo: é texto livre e muda a cada envio.
    acompanhadas = dor_atleta[dor_atleta["regiao_codigo"] != OUTRO]
    if acompanhadas.empty:
        graus = pd.DataFrame(index=datas)
    else:
        graus = (
            acompanhadas.pivot_table(index="dia", columns="regiao_codigo", values="intensidade", aggfunc="max")
            .reindex(datas)
            .astype(float)
        )
    presente = graus.notna()

    # 1. Recorrência: região em pelo menos N das últimas K respostas.
    contagem = presente.astype(int).rolling(p.recorrencia_respostas, min_periods=1).sum()
    for codigo in graus.columns:
        dia = ultimo_dia(contagem[codigo] >= p.recorrencia_minimo)
        if dia is not None:
            total = min(p.recorrencia_respostas, datas.get_loc(dia) + 1)
            registrar(RECORRENCIA, codigo, dia, f"{int(contagem.at[dia, codigo])} das últimas {total} respostas")

    # 2. Persistência: região em N respostas seguidas (uma resposta sem ela zera a contagem).
    for codigo in graus.columns:
        marcada = presente[codigo]
        seguidas = marcada.astype(int).groupby((~marcada).cumsum()).cumsum()
        dia = ultimo_dia(seguidas >= p.persistencia_minimo)
        if dia is not None:
            registrar(PERSISTENCIA, codigo, dia, f"{int(seguidas.at[dia])} respostas seguidas")

    # 3. Piora: grau subindo em N respostas seguidas (ex.: 3 -> 4 -> 6).
    subiu = graus.diff() > 0
    subidas = subiu.astype(int).rolling(p.piora_respostas - 1, min_periods=p.piora_respostas - 1).sum()
    for codigo in graus.columns:
        dia = ultimo_dia(subidas[codigo] >= p.piora_respostas - 1)
        if dia is not None:
            pos = datas.get_loc(dia)
            valores = graus[codigo].iloc[pos - p.piora_respostas + 1: pos + 1]
            registrar(PIORA, codigo, dia, " → ".join(str(int(v)) for v in valores))

    # 4. Intensidade: grau alto em qualquer resposta da janela (inclui "Outro").
    fortes = dor_atleta[
        (dor_atleta["intensidade"] >= p.intensidade_minima)
        & (dor_atleta["dia"] >= inicio) & (dor_atleta["dia"] <= fim)
    ]
    for codigo, grupo in fortes.groupby("regiao_codigo"):
        ultima = grupo.sort_values("dia").iloc[-1]
        detalhe = f"Grau {int(ultima['intensidade'])}"
        if len(grupo) > 1:
            detalhe += f" ({len(grupo)} respostas com grau {p.intensidade_minima} ou mais)"
        registrar(INTENSIDADE, codigo, ultima["dia"], detalhe,
                  rotulo_regiao(codigo, ultima["regiao"], ultima.get("descricao_outro")))

    # 5. Espalhamento: pelo menos N regiões novas dentro de K respostas seguidas.
    #    Nova = não apareceu nos últimos D dias do calendário antes daquele dia.
    if not acompanhadas.empty:
        aparicoes = acompanhadas[["regiao_codigo", "dia"]].drop_duplicates().sort_values(["regiao_codigo", "dia"])
        anterior = aparicoes.groupby("regiao_codigo")["dia"].shift(1)
        nova = anterior.isna() | ((aparicoes["dia"] - anterior).dt.days > p.regiao_nova_dias)
        novas_por_dia = aparicoes[nova].groupby("dia")["regiao_codigo"].agg(list)
        ultimo = None
        for pos in range(len(datas)):
            if not na_janela.iloc[pos]:
                continue
            recentes = datas[max(0, pos - p.espalhamento_respostas + 1): pos + 1]
            codigos = sorted({c for d in recentes for c in novas_por_dia.get(d, [])}, key=ordem_regiao)
            if len(codigos) >= p.espalhamento_minimo:
                ultimo = (datas[pos], codigos)
        if ultimo is not None:
            dia, codigos = ultimo
            registrar(ESPALHAMENTO, None, dia,
                      f"{len(codigos)} regiões novas em {p.espalhamento_respostas} respostas",
                      _juntar(nomes.get(c, c) for c in codigos))

    return alertas


def mapa_de_dor(dias: pd.DataFrame, dores: pd.DataFrame, atleta_id, data_ref, params: Parametros = Parametros()) -> pd.DataFrame:
    """Grau por região (linhas, pelo código) e dia respondido (colunas) dentro da janela.

    Usado no mapa de calor. Dias respondidos sem dor aparecem como colunas vazias.
    """
    fim = pd.Timestamp(data_ref).normalize()
    inicio = fim - pd.Timedelta(days=params.janela_dias - 1)
    do_atleta = dias[(dias["atleta_id"] == atleta_id) & (dias["dia"] >= inicio) & (dias["dia"] <= fim)]
    datas = pd.DatetimeIndex(sorted(do_atleta["dia"].unique()))
    dor = dores_dos_dias(do_atleta, dores)
    if dor.empty:
        return pd.DataFrame(columns=datas, dtype=float)
    tabela = dor.pivot_table(index="regiao_codigo", columns="dia", values="intensidade", aggfunc="max")
    tabela = tabela.reindex(columns=datas)
    return tabela.loc[sorted(tabela.index, key=ordem_regiao)]
