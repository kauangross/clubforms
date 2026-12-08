import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pandas as pd

from historico import montar_resumo
from recuperacao import recuperacao_semanal
from sinais import (
    ESPALHAMENTO, INTENSIDADE, PERSISTENCIA, PIORA, RECORRENCIA,
    calcular_sinais, respostas_do_dia,
)

NOMES = {
    "3": "Right Thigh Adductor", "7": "Right Posterior Thigh", "9": "Right Calf",
    "F": "Lower Back", "N": "Right Wrist", "P": "Neck", "OTHER": "Other", "NONE": "0 – No pain",
}
REF = "2026-11-30"


def dias_seguidos(fim: str, quantidade: int) -> list:
    ultimo = pd.Timestamp(fim)
    return [(ultimo - pd.Timedelta(days=quantidade - 1 - i)).strftime("%Y-%m-%d") for i in range(quantidade)]


def montar(historico, atleta="Atleta Teste", atleta_id="a1", recuperacao=None):
    respostas, dores = [], []
    for i, (dia, regioes) in enumerate(historico):
        resposta_id = f"{atleta_id}-{i}"
        respostas.append({
            "resposta_id": resposta_id, "atleta_id": atleta_id, "atleta": atleta,
            "enviado_em": pd.Timestamp(dia, tz="America/Sao_Paulo") + pd.Timedelta(hours=8, minutes=i),
            "dia": pd.Timestamp(dia),
            "recovery": recuperacao[i] if recuperacao else 8.0,
        })
        if not regioes:
            dores.append({"resposta_id": resposta_id, "regiao_codigo": "NONE", "regiao": NOMES["NONE"],
                          "intensidade": float("nan"), "descricao_outro": None})
        for codigo, valor in regioes.items():
            grau, descricao = valor if isinstance(valor, tuple) else (valor, None)
            dores.append({"resposta_id": resposta_id, "regiao_codigo": codigo, "regiao": NOMES[codigo],
                          "intensidade": float(grau), "descricao_outro": descricao})
    return pd.DataFrame(respostas), pd.DataFrame(dores)


def regras(alertas, codigo=None):
    if codigo is not None:
        alertas = alertas[alertas["regiao_codigo"] == codigo]
    return set(alertas["regra"])


class TestRegrasDeDor(unittest.TestCase):
    def test_recorrencia_com_3_das_ultimas_7(self):
        dias = dias_seguidos(REF, 7)
        historico = [(d, {"F": 3} if i in (0, 3, 6) else {}) for i, d in enumerate(dias)]
        alertas = calcular_sinais(*montar(historico), REF)
        self.assertEqual(regras(alertas, "F"), {RECORRENCIA})
        self.assertEqual(alertas.iloc[0]["detalhe"], "3 of the last 7 answers")

    def test_recorrencia_nao_dispara_com_2(self):
        dias = dias_seguidos(REF, 7)
        historico = [(d, {"F": 3} if i in (0, 6) else {}) for i, d in enumerate(dias)]
        self.assertTrue(calcular_sinais(*montar(historico), REF).empty)

    def test_persistencia_com_5_respostas_seguidas(self):
        historico = [(d, {"9": 2}) for d in dias_seguidos(REF, 5)]
        alertas = calcular_sinais(*montar(historico), REF)
        self.assertIn(PERSISTENCIA, regras(alertas, "9"))
        self.assertEqual(alertas[alertas["regra"] == PERSISTENCIA].iloc[0]["detalhe"], "5 answers in a row")

    def test_sem_dor_interrompe_a_persistencia(self):
        dias = dias_seguidos(REF, 6)
        historico = [(d, {} if i == 2 else {"9": 2}) for i, d in enumerate(dias)]
        self.assertNotIn(PERSISTENCIA, regras(calcular_sinais(*montar(historico), REF)))

    def test_conta_respostas_e_nao_dias_do_calendario(self):
        dias = ["2026-11-23", "2026-11-24", "2026-11-26", "2026-11-28", "2026-11-30"]
        alertas = calcular_sinais(*montar([(d, {"9": 2}) for d in dias]), REF)
        self.assertIn(PERSISTENCIA, regras(alertas, "9"))

    def test_piora_com_grau_subindo_em_3_respostas(self):
        historico = list(zip(dias_seguidos(REF, 3), [{"9": 3}, {"9": 4}, {"9": 6}]))
        alertas = calcular_sinais(*montar(historico), REF)
        piora = alertas[alertas["regra"] == PIORA]
        self.assertEqual(len(piora), 1)
        self.assertEqual(piora.iloc[0]["detalhe"], "3 → 4 → 6")

    def test_piora_nao_dispara_com_grau_repetido_ou_resposta_sem_a_regiao(self):
        repetido = list(zip(dias_seguidos(REF, 3), [{"9": 3}, {"9": 3}, {"9": 4}]))
        com_falha = list(zip(dias_seguidos(REF, 4), [{"9": 3}, {"9": 4}, {}, {"9": 6}]))
        self.assertNotIn(PIORA, regras(calcular_sinais(*montar(repetido), REF)))
        self.assertNotIn(PIORA, regras(calcular_sinais(*montar(com_falha), REF)))

    def test_intensidade_inclui_outro_com_a_descricao(self):
        historico = [(REF, {"OTHER": (8, "Side of the neck")})]
        alertas = calcular_sinais(*montar(historico), REF)
        self.assertEqual(list(alertas["regra"]), [INTENSIDADE])
        self.assertEqual(alertas.iloc[0]["regiao"], "Other: Side of the neck")

    def test_intensidade_abaixo_de_7_ou_fora_da_janela_nao_dispara(self):
        self.assertTrue(calcular_sinais(*montar([(REF, {"3": 6})]), REF).empty)
        self.assertTrue(calcular_sinais(*montar([("2026-11-10", {"3": 9}), (REF, {})]), REF).empty)

    def test_espalhamento_com_2_regioes_novas_em_3_respostas(self):
        historico = list(zip(dias_seguidos(REF, 3), [{}, {"N": 3}, {"P": 4}]))
        alertas = calcular_sinais(*montar(historico), REF)
        espalhamento = alertas[alertas["regra"] == ESPALHAMENTO]
        self.assertEqual(len(espalhamento), 1)
        self.assertEqual(espalhamento.iloc[0]["regiao"], "Right Wrist and Neck")

    def test_regiao_vista_nos_14_dias_anteriores_nao_e_nova(self):
        historico = [("2026-11-20", {"N": 2})] + list(zip(dias_seguidos(REF, 3), [{}, {"N": 3}, {"P": 4}]))
        self.assertNotIn(ESPALHAMENTO, regras(calcular_sinais(*montar(historico), REF)))

    def test_vale_o_ultimo_envio_do_dia(self):
        respostas, dores = montar([(REF, {"3": 8}), (REF, {})])
        self.assertEqual(len(respostas_do_dia(respostas)), 1)
        self.assertTrue(calcular_sinais(respostas, dores, REF).empty)

    def test_sem_respostas_nao_gera_alerta(self):
        respostas, dores = montar([])
        respostas = pd.DataFrame(columns=["resposta_id", "atleta_id", "atleta", "enviado_em", "dia", "recovery"])
        dores = pd.DataFrame(columns=["resposta_id", "regiao_codigo", "regiao", "intensidade", "descricao_outro"])
        self.assertTrue(calcular_sinais(respostas, dores, REF).empty)


class TestRecuperacaoSemanal(unittest.TestCase):
    def test_semana_abaixo_do_normal_fica_marcada(self):
        dias = dias_seguidos("2026-11-26", 17)
        recuperacao = [8, 8, 7, 8, 8, 7, 8, 8, 7, 8, 8, 7, 8, 8] + [4, 5, 4]
        respostas, _ = montar([(d, {}) for d in dias], recuperacao=recuperacao)
        semanal = recuperacao_semanal(respostas_do_dia(respostas), REF, semanas=3).set_index("semana")
        self.assertTrue(semanal.loc[pd.Timestamp("2026-11-23"), "queda"])
        self.assertFalse(semanal.loc[pd.Timestamp("2026-11-16"), "queda"])
        self.assertAlmostEqual(semanal.loc[pd.Timestamp("2026-11-23"), "media"], (8 + 4 + 5 + 4) / 4)

    def test_sem_respostas_anteriores_suficientes_nao_marca(self):
        dias = dias_seguidos("2026-11-26", 6)
        respostas, _ = montar([(d, {}) for d in dias], recuperacao=[8, 8, 8, 4, 4, 4])
        semanal = recuperacao_semanal(respostas_do_dia(respostas), REF, semanas=2)
        self.assertFalse(semanal["queda"].any())


class TestResumoDoAtleta(unittest.TestCase):
    def test_resumo_em_json_so_do_atleta_pedido(self):
        r1, d1 = montar(list(zip(dias_seguidos(REF, 3), [{"9": 3}, {"9": 4}, {"9": 7}])), atleta_id="a1")
        r2, d2 = montar([(REF, {"3": 9})], atleta="Outro", atleta_id="a2")
        respostas, dores = pd.concat([r1, r2], ignore_index=True), pd.concat([d1, d2], ignore_index=True)
        resumo = montar_resumo(respostas, dores, "a1", REF)
        self.assertEqual(resumo["data_referencia"], REF)
        self.assertEqual({a["regra"] for a in resumo["alertas"]}, {INTENSIDADE, PIORA, RECORRENCIA})
        self.assertTrue(all(a["regiao"] == "Right Calf" for a in resumo["alertas"]))
        self.assertEqual(resumo["alertas"][0]["dia"], REF)
        self.assertEqual(resumo["semanas_em_queda"], [])
        json.dumps(resumo, allow_nan=False)

    def test_resumo_com_espalhamento_vira_json_valido(self):
        historico = list(zip(dias_seguidos(REF, 3), [{}, {"N": 3}, {"P": 4}]))
        resumo = montar_resumo(*montar(historico), "a1", REF)
        espalhamento = [a for a in resumo["alertas"] if a["regra"] == ESPALHAMENTO]
        self.assertEqual(espalhamento[0]["regiao_codigo"], None)
        json.dumps(resumo, allow_nan=False)


if __name__ == "__main__":
    unittest.main()
