UPDATE atleta a
SET nome = 'Demo Athlete ' || right(a.nome, 2)
WHERE a.nome ~ '^Atleta Demonstração 0[1-5]$'
  AND NOT EXISTS (
    SELECT 1 FROM atleta b
    WHERE lower(btrim(b.nome)) = lower('Demo Athlete ' || right(a.nome, 2))
  );

INSERT INTO atleta (nome)
SELECT demo.nome
FROM (VALUES
  ('Demo Athlete 01'),
  ('Demo Athlete 02'),
  ('Demo Athlete 03'),
  ('Demo Athlete 04'),
  ('Demo Athlete 05')
) AS demo(nome)
WHERE NOT EXISTS (SELECT 1 FROM atleta a WHERE lower(btrim(a.nome)) = lower(btrim(demo.nome)));
