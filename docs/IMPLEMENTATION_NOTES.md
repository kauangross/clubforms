# Notas de implementação — primeira iteração

## Decisões já refletidas no código

- Interface com navegação horizontal superior e os itens “Formulário” e “Painel do staff”.
- Página inicial contém o único formulário do MVP.
- Jogador escolhido em uma lista carregada da tabela `atleta`.
- Data visível no browser é informativa; o timestamp persistido é criado pelo PostgreSQL durante o envio.
- Uma linha em `resposta_questionario` por envio, permitindo múltiplas respostas por atleta.
- Painel sem paginação, filtros, pesquisa ou ordenação definida.
- Detalhes de resposta somente leitura. Não há rota de edição.
- Exclusão lógica via `deleted_at`; sem rota de restauração.
- A exportação FHIR não encontra respostas com `deleted_at` preenchido.
- Respostas e itens relacionados são gravados em uma transação.
- Envio recusado devolve o formulário (HTTP 422) com os valores preenchidos e a lista completa de erros.
- Lista de atletas do formulário em ordem alfabética; dois atletas ativos não podem ter o mesmo nome (migração `002_atleta_nome_unico.sql`).
- Catálogo de regiões separado dos atletas fictícios (`db:seed` x `db:seed:demo`); o servidor não sobe se o catálogo estiver incompleto.
- Ids FHIR do Bundle e das Observations determinísticos (UUID v5 a partir do id da resposta); id dos CodeSystems igual ao final da URL canônica.
- Questionnaire FHIR com as escalas (`minValue`/`maxValue`) e as regras da dor (`enableWhen`); um único CodeSystem de indicadores, com o mesmo código na pergunta e na Observation; atleta como `author`/`source` da resposta e `performer` das Observations.
- Dependências travadas em `package-lock.json`; instalar com `npm ci`.
- Página de histórico do atleta (`/admin/atletas/:id`): gráficos das respostas, mapa de calor da dor e recuperação semanal das últimas 4 semanas, em SVG. Os alertas de dor vêm da análise em Python + Pandas (`analytics/historico.py`), executada pelo servidor; sem Python, a página abre sem os alertas. `npm run db:seed:history` cria o histórico fictício da demonstração.

## Questionário levado do documento de referência

- Recuperação: 1–10.
- Horas de sono: número decimal; a referência indica escala 1–10 e exemplo 5,5 h.
- Qualidade do sono: 1–7.
- Estresse: 1–7.
- Fadiga muscular: 1–7.
- Hidratação: 1–8.
- Dor localizada: 39 regiões, opção `NONE` exclusiva e `OTHER` com descrição.
- Intensidade da dor: 1–10 para cada região dolorosa marcada.

## Limites intencionais da primeira iteração

- Não há autenticação/autorização. O painel e a ação de exclusão ficam acessíveis a qualquer pessoa que alcance o endereço. Rodar somente localmente com dados sintéticos.
- Não há tela de cadastro/gestão de atletas; o cadastro inicial é feito no banco.
- Não há ingestão de colete GPS (IoT) nem telas mobile dedicadas.
- As regras de dor foram testadas com cenários fictícios, não validadas com dados reais.
- Não há restauração de exclusões nem eliminação definitiva automatizada.
- Ainda faltam testes de integração com PostgreSQL, smoke test HTTP completo e validação formal no validador HL7.

## Ponto de atenção semântico

A referência especifica um grau de dor por região marcada. O banco, o formulário e o FHIR foram estruturados com uma intensidade individual por região. O mapeamento anatômico usa códigos locais do clube; a conversão para SNOMED CT ainda deve ser revisada antes de afirmar equivalência terminológica.
