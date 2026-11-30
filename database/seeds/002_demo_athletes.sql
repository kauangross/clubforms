-- Somente dados fictícios para testar a aplicação localmente.
-- Substitua esta lista pelo cadastro autorizado dos atletas antes de qualquer uso real.
INSERT INTO atleta (nome)
SELECT demo.nome
FROM (VALUES
  ('Atleta Demonstração 01'),
  ('Atleta Demonstração 02'),
  ('Atleta Demonstração 03'),
  ('Atleta Demonstração 04'),
  ('Atleta Demonstração 05')
) AS demo(nome)
-- Mesma comparação do índice atleta_nome_ativo_unico (maiúsculas/espaços ignorados).
WHERE NOT EXISTS (SELECT 1 FROM atleta a WHERE lower(btrim(a.nome)) = lower(btrim(demo.nome)));
