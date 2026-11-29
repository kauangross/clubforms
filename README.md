# ClubForms — base do MVP

Primeira base executável do ClubForms: formulário de bem-estar do atleta, armazenamento no PostgreSQL, painel do staff, consulta somente leitura, exclusão lógica e exportação individual em FHIR R4.

> **Importante:** esta versão é uma base de desenvolvimento. Não há autenticação nem autorização no painel. Use somente dados fictícios e ambiente local isolado. Não coloque dados reais de saúde nesta versão.

## 1. Stack

- Node.js 22 ou superior
- Express 4
- EJS, HTML, CSS e JavaScript
- PostgreSQL 17
- `pg` para acesso ao banco
- Exportação JSON FHIR R4 construída a partir dos dados persistidos

## 2. Requisitos locais

- **Node.js 22 ou superior** (confira com `node -v`). No macOS: `brew install node@22` ou o instalador de nodejs.org.
- **npm** (vem com o Node.js).
- **Docker Desktop** instalado e **aberto**. O banco PostgreSQL roda dentro dele; não é preciso instalar o PostgreSQL na máquina.

## 3. Como rodar

O projeto tem duas partes que rodam separadas:

| Parte | Onde roda | Como sobe |
|---|---|---|
| Banco PostgreSQL 17 | Container `clubforms-db` no Docker | `docker compose up -d --wait db` |
| Aplicação (Node/Express) | Terminal | `npm run dev` |

**O `npm run dev` não sobe o banco.** O banco precisa estar no ar antes; veja a seção 3.3.

### 3.1 Primeira vez

Com o Docker Desktop aberto:

```bash
git clone https://github.com/kauangross/clubforms.git
cd clubforms
cp .env.example .env              # cria a configuração local
npm ci                            # instala as dependências exatas do package-lock.json
docker compose up -d --wait db    # baixa a imagem e sobe o banco (espera ficar pronto)
npm run db:migrate                # cria as tabelas
npm run db:seed:demo              # catálogo de regiões + 3 atletas fictícios
npm run dev                       # inicia a aplicação
```

Abra:

- Formulário: http://localhost:3000
- Painel do staff: http://localhost:3000/admin

Quando aparecer `ClubForms disponível em http://localhost:3000` no terminal, a aplicação está pronta. Com `npm run dev`, ela reinicia sozinha quando um arquivo `.js` é salvo.

### 3.2 No dia a dia

```bash
docker compose up -d --wait db    # garante que o banco está no ar (se já estiver, não faz nada)
npm run dev
```

Depois de um `git pull` com mudanças da equipe, rode também:

```bash
npm ci                 # se o package-lock.json mudou
npm run db:migrate     # aplica migrações novas; as já aplicadas são ignoradas
```

### 3.3 O banco sobe sozinho?

Em parte. O container está configurado com `restart: unless-stopped`:

- Depois de criado pela primeira vez, o banco **volta sozinho** sempre que o Docker Desktop é aberto, inclusive após reiniciar o computador.
- O banco **não volta sozinho** se o Docker Desktop estiver fechado ou se você o parou com `docker compose stop`.
- Rodar `docker compose up -d --wait db` antes do `npm run dev` é sempre seguro: se o banco já estiver no ar, o comando não faz nada.

Para ver se o banco está no ar:

```bash
docker compose ps      # STATUS deve mostrar "healthy"
```

### 3.4 Parar, reiniciar e zerar

| Ação | Comando | Os dados continuam? |
|---|---|---|
| Parar a aplicação | `Ctrl + C` no terminal do `npm run dev` | Sim |
| Parar o banco | `docker compose stop` | Sim |
| Remover o container do banco | `docker compose down` | Sim (ficam no volume) |
| **Apagar o banco inteiro** e começar do zero | `docker compose down -v` | **Não**: apaga todas as respostas e atletas |

Depois de apagar com `down -v`, repita `docker compose up -d --wait db`, `npm run db:migrate` e `npm run db:seed:demo`.

Para abrir um terminal SQL no banco (não precisa do PostgreSQL instalado no Mac):

```bash
docker compose exec db psql -U clubforms -d clubforms
```

### 3.5 Porta do banco: 5433

O banco do Docker fica na porta **5433** do computador (dentro do container ele continua na 5432). Assim ele não conflita com outro PostgreSQL que já esteja instalado na máquina na porta padrão 5432, por exemplo via Homebrew ou Postgres.app.

A porta aparece em dois lugares, que precisam bater:

- `docker-compose.yml`: `"5433:5432"`
- `.env`: `DATABASE_URL=postgres://clubforms:clubforms_dev@localhost:5433/clubforms`

### 3.6 Problemas comuns

| Mensagem | Causa | O que fazer |
|---|---|---|
| `ports are not available ... address already in use` | Outro programa já usa a porta do banco | Veja qual é com `lsof -nP -iTCP:5433 -sTCP:LISTEN`; pare-o ou troque a porta nos dois lugares da seção 3.5 |
| `password authentication failed for user "clubforms"` | A `DATABASE_URL` aponta para outro PostgreSQL (em geral a porta errada no `.env`) | Confira se a porta do `.env` é a mesma do `docker-compose.yml` |
| `connect ECONNREFUSED` | O banco não está no ar | Abra o Docker Desktop e rode `docker compose up -d --wait db` |
| `Cannot connect to the Docker daemon` | Docker Desktop fechado | Abra o Docker Desktop e espere ele iniciar |
| `As tabelas do ClubForms não existem neste banco` | Migrações não aplicadas | `npm run db:migrate` |
| `Catálogo de regiões corporais incompleto` | Catálogo de regiões não carregado | `npm run db:seed` |
| `Nenhum jogador cadastrado` na tela | Não há atletas no banco | `npm run db:seed:demo` ou cadastre atletas (seção 3.7) |
| `app crashed` no nodemon depois de corrigir o `.env` | O nodemon não recarrega o `.env` | Pare com `Ctrl + C` e rode `npm run dev` de novo |

### 3.7 Carga inicial e cadastro de atletas

Há dois comandos de carga inicial:

| Comando | O que carrega | Quando usar |
|---|---|---|
| `npm run db:seed` | Somente o catálogo de regiões corporais (obrigatório) | Qualquer ambiente, inclusive com atletas reais |
| `npm run db:seed:demo` | Catálogo + três atletas fictícios | Desenvolvimento e demonstração |

Ao iniciar, o servidor confere se as tabelas existem e se o catálogo de regiões está completo. Se faltar algo, ele não sobe e indica o comando a executar (`npm run db:migrate` ou `npm run db:seed`).

Os scripts de banco usam a mesma conexão da aplicação, inclusive `DB_SSL=true` para bancos que exigem SSL.

O seed de demonstração inclui três nomes fictícios (`Atleta Demonstração 01`, etc.) para permitir testar o formulário. Eles não representam atletas reais. Para cadastrar atletas manualmente, abra o terminal SQL (`docker compose exec db psql -U clubforms -d clubforms`) e execute:

```sql
INSERT INTO atleta (nome) VALUES
  ('Nome do Jogador 1'),
  ('Nome do Jogador 2');
```

Não execute os exemplos de demonstração em uma base com dados reais sem revisar os seeds.

No formulário, os atletas aparecem em ordem alfabética. Como o jogador se identifica apenas pelo nome, o banco não aceita dois atletas **ativos** com o mesmo nome (ignorando maiúsculas/minúsculas e espaços nas pontas). Para homônimos, diferencie o nome cadastrado, por exemplo `Gabriel Silva (2005)`.

## 4. Fluxos implementados

1. **Formulário (`GET /`)**: seleção do jogador, data exibida no navegador, indicadores de bem-estar e dor localizada.
2. **Envio (`POST /responses`)**: validação no servidor e gravação da submissão e respostas em uma única transação. Se o envio for recusado, o formulário volta (HTTP 422) com tudo o que foi preenchido, incluindo os graus de dor, e com a lista completa de erros.
3. **Painel do staff (`GET /admin`)**: lista todos os envios ativos, sem filtros, paginação ou ordenação definida.
4. **Detalhes (`GET /admin/responses/:id`)**: mostra o nome, a data/hora e as respostas em modo somente leitura.
5. **Exclusão lógica (`POST /admin/responses/:id/delete`)**: preenche `deleted_at`; os dados e itens relacionados permanecem no banco.
6. **FHIR (`GET /api/fhir/export/:id`)**: baixa um Bundle individual. Respostas excluídas não podem ser exportadas por esta rota.
7. **Questionnaire FHIR (`GET /api/fhir/questionnaire`)**: disponibiliza a definição do questionário.

Não existe rota de edição de resposta.

## 5. Formulário de bem-estar

A primeira versão usa as perguntas e escalas descritas no documento base do projeto:

| Pergunta | Tipo / escala usada nesta base |
|---|---|
| Como está sua recuperação? | Inteiro, 1–10 |
| Quantas horas você dormiu na última noite? | Número decimal, 1–10, aceita casas decimais (ex.: 5,5) |
| Qual a qualidade do seu sono? | Inteiro, 1–7 |
| Qual seu nível de estresse hoje? | Inteiro, 1–7 |
| Qual seu nível de fadiga muscular? | Inteiro, 1–7 |
| Qual seu nível de hidratação? | Inteiro, 1–8 |
| Dor localizada | Seleção múltipla entre as 39 regiões; “0 – Sem dor” é exclusiva; “Outro” exige descrição |
| Grau da dor | Inteiro, 1–10 para cada região marcada |

A escala de horas de sono foi mantida como 1–10 porque é assim que aparece no documento fornecido, embora o valor seja armazenado como número de horas. Confirme essa regra com o formulário de referência antes de fechar a versão de produção.

O catálogo contém 39 regiões transcritas do documento base, além das opções `NONE` (0 – Sem dor) e `OTHER` (Outro).

A obrigatoriedade de todos os campos e a seleção de pelo menos uma opção em dor foram adotadas como premissas iniciais para permitir um envio completo; o documento de referência não detalha a obrigatoriedade campo a campo. Confirme essas regras com o formulário original antes de produção.

## 6. Banco de dados

### 6.1 Como o schema é criado

O schema não é criado à mão: ele fica em arquivos SQL versionados em `database/migrations/` e é aplicado com:

```bash
npm run db:migrate
```

| Migração | O que cria |
|---|---|
| `001_initial_schema.sql` | As 5 tabelas do ClubForms, chaves estrangeiras, índices, regras de validação e o trigger de "Sem dor" exclusiva |
| `002_atleta_nome_unico.sql` | Índice que impede dois atletas **ativos** com o mesmo nome. Se a base já tiver nomes repetidos, a migração para e lista quais são |

O script `scripts/migrate.js` registra cada arquivo aplicado na tabela `schema_migrations`. Ao rodar de novo, só os arquivos novos são aplicados. Todas as migrações pendentes rodam em **uma única transação**: se uma falhar, nenhuma é aplicada.

O catálogo de regiões e os atletas fictícios **não** fazem parte do schema; são dados carregados por `npm run db:seed` / `npm run db:seed:demo` (seção 3.7).

### 6.2 Tabelas

```mermaid
erDiagram
    atleta ||--o{ resposta_questionario : "envia"
    resposta_questionario ||--|{ resposta_pergunta : "tem 6 respostas"
    resposta_questionario ||--|{ resposta_dor : "tem 1 ou mais regiões"
    regiao_corporal ||--o{ resposta_dor : "é marcada em"
```

**`atleta`**: cadastro dos jogadores, usado no campo de seleção do formulário e como referência do `Patient` no FHIR.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | UUID | Chave primária, gerada pelo banco |
| `nome` | VARCHAR(120) | Obrigatório, não pode ser vazio; único entre atletas ativos (maiúsculas e espaços nas pontas ignorados) |
| `ativo` | BOOLEAN | Padrão `TRUE`; só atletas ativos aparecem no formulário |
| `created_at` | TIMESTAMPTZ | Data de cadastro |

**`regiao_corporal`**: catálogo das 39 regiões do clube e das opções especiais.

| Coluna | Tipo | Observação |
|---|---|---|
| `codigo` | VARCHAR(10) | Chave primária: `1`–`22`, `A`–`R` (sem `K`), `NONE` (0 – Sem dor), `OTHER` (Outro) |
| `nome` | VARCHAR(120) | Nome exibido |
| `tipo` | VARCHAR(20) | `regiao`, `sem_dor` ou `outro` |
| `ativa` | BOOLEAN | Reservado; hoje o formulário usa a lista de `backend/src/config/pain-regions.js` |

**`resposta_questionario`**: um registro por envio do formulário. O mesmo atleta pode ter vários.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | UUID | Chave primária; também é o id do `QuestionnaireResponse` no FHIR |
| `atleta_id` | UUID | Referência a `atleta` |
| `questionnaire_version` | VARCHAR(20) | Versão do formulário usada no envio (hoje `1.0.0`) |
| `submitted_at` | TIMESTAMPTZ | Horário oficial do envio, gerado pelo banco |
| `deleted_at` | TIMESTAMPTZ | Preenchido na exclusão lógica; `NULL` = resposta ativa |

**`resposta_pergunta`**: as 6 respostas de bem-estar de cada envio.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | BIGINT | Chave primária automática |
| `resposta_id` | UUID | Referência a `resposta_questionario` |
| `question_code` | VARCHAR(100) | `recovery`, `sleep_hours`, `sleep_quality`, `stress`, `muscular_fatigue` ou `hydration` |
| `answer_value` | JSONB | Valor numérico respondido (ex.: `8`, `7.5`) |

Cada pergunta aparece uma única vez por envio (`UNIQUE (resposta_id, question_code)`).

**`resposta_dor`**: uma linha por região marcada no envio.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | BIGINT | Chave primária automática |
| `resposta_id` | UUID | Referência a `resposta_questionario` |
| `regiao_codigo` | VARCHAR(10) | Referência a `regiao_corporal` |
| `intensidade` | SMALLINT | Grau de 1 a 10; vazio quando a opção é `NONE` |
| `descricao_outro` | TEXT | Obrigatória quando a opção é `OTHER`; vazia nos outros casos |

Cada região aparece uma única vez por envio (`UNIQUE (resposta_id, regiao_codigo)`).

**`schema_migrations`**: controle interno das migrações aplicadas (`filename`, `applied_at`). Não editar à mão.

### 6.3 Regras garantidas pelo banco

Mesmo que a aplicação tenha um bug, o banco recusa:

- **"Sem dor" junto com outra região** no mesmo envio (trigger `trg_validar_exclusividade_sem_dor`, verificado no `COMMIT`; o envio inteiro é desfeito).
- **Grau fora de 1–10**, grau em "Sem dor", ou "Outro" sem descrição (`CHECK resposta_dor_intensidade_valida`).
- **Região que não existe no catálogo** (chave estrangeira para `regiao_corporal`).
- **Apagar fisicamente** um envio que tem respostas, um atleta que tem envios ou uma região já usada (`ON DELETE RESTRICT`).
- **Dois atletas ativos com o mesmo nome** (índice `atleta_nome_ativo_unico`).

O que **não** é garantido pelo banco, só pela aplicação:

- Que cada envio tenha as 6 perguntas e pelo menos uma linha de dor (validado em `backend/src/validators/submission.validator.js`).
- Que os valores de `answer_value` estejam dentro das escalas.
- Que respostas não sejam editadas: não existe rota de edição, mas o banco aceita `UPDATE` feito direto via SQL.

### 6.4 Consultar o schema

```bash
docker compose exec db psql -U clubforms -d clubforms
```

Dentro do psql:

```text
\dt                       -- lista as tabelas
\d resposta_dor           -- colunas, chaves, índices, regras e triggers de uma tabela
SELECT * FROM schema_migrations;   -- migrações já aplicadas
\q                        -- sai
```

### 6.5 Criar uma migração nova

1. Crie um arquivo em `database/migrations/` com o **próximo número** e uma descrição curta, por exemplo `003_adiciona_posicao_atleta.sql`. Os arquivos são aplicados em ordem alfabética, por isso o número com 3 dígitos.
2. Escreva o SQL. Prefira comandos que não quebram se rodarem duas vezes (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).
3. Rode `npm run db:migrate` e confira com `\d <tabela>`.
4. Faça commit do arquivo junto com o código que depende dele. Quem atualizar o projeto roda `npm run db:migrate` (seção 3.2).

**Nunca edite uma migração que já foi aplicada** (em qualquer máquina da equipe): o script não a roda de novo, e os bancos ficariam diferentes. Para corrigir algo, crie uma migração nova.

### 6.6 Questionário e exclusão lógica

O cadastro do formulário fica versionado no código (`backend/src/config/questionnaire.js`) e a definição FHIR é gerada em `backend/src/services/fhir/questionnaire.resource.js`. Para uma única definição estática, não foi criada tabela editável de questionários.

A exclusão atualiza `resposta_questionario.deleted_at`. A listagem, o detalhe e a exportação FHIR consultam apenas respostas com `deleted_at IS NULL`. As linhas de `resposta_pergunta` e `resposta_dor` continuam no banco. Não foi implementada restauração na interface.

## 7. FHIR R4

O endpoint gera JSON FHIR R4 em um `Bundle` do tipo `collection`, incluindo:

- `Patient` com identificador pseudonimizado derivado do UUID do atleta (o nome do atleta não é incluído no recurso Patient exportado);
- `Questionnaire` com as perguntas, escalas e opções;
- `QuestionnaireResponse` com as respostas do envio;
- `Observation` para recuperação, sono, qualidade do sono, estresse, fadiga, hidratação e cada região dolorosa;
- `CodeSystem` locais para perguntas, indicadores e regiões corporais.

Para o grau da dor é usado o código LOINC `72514-3`, conforme o documento base. As regiões corporais usam códigos locais do clube; o mapeamento para SNOMED CT permanece pendente de validação semântica.

Os ids do `Bundle` e das `Observation` são determinísticos (UUID v5 derivado do id da resposta): exportar a mesma resposta mais de uma vez gera os mesmos ids, e só o `Bundle.timestamp` muda. O id de cada `CodeSystem` é o final da sua URL canônica, de modo que o `fullUrl` termina em `/CodeSystem/<id>`.

Esta aplicação implementa uma **camada de exportação**; não é um servidor FHIR completo. A estrutura gerada ainda precisa ser validada com o validador oficial HL7 FHIR R4 antes de ser apresentada como formalmente validada.

## 8. Rotas

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/` | Página inicial / formulário |
| POST | `/responses` | Validar e armazenar envio |
| GET | `/admin` | Lista de respostas ativas |
| GET | `/admin/responses/:id` | Detalhes somente leitura |
| POST | `/admin/responses/:id/delete` | Exclusão lógica |
| GET | `/api/fhir/questionnaire` | Definição FHIR do questionário |
| GET | `/api/fhir/export/:id` | Bundle FHIR R4 de uma resposta |

## 9. Estrutura de pastas

```text
clubforms/
├── backend/
│   └── src/
│       ├── config/             # Banco, perguntas e catálogo de dor
│       ├── controllers/        # Controladores HTTP
│       ├── middlewares/        # Erros e 404
│       ├── repositories/       # Consultas e persistência PostgreSQL
│       ├── routes/             # Rotas web e FHIR
│       ├── services/           # Regras de negócio e exportação FHIR
│       ├── validators/         # Validação de submissão
│       ├── views/               # Templates EJS
│       └── public/              # CSS e JavaScript do navegador
├── database/
│   ├── migrations/             # Estrutura do banco
│   └── seeds/                  # Catálogo e atletas fictícios
├── scripts/                    # Migração e seeds
├── tests/                      # Testes automatizados iniciais
├── docker-compose.yml
├── .env.example
└── README.md
```

## 10. Testes disponíveis

```bash
npm test
```

Os testes iniciais verificam regras da submissão (escalas, seleção exclusiva de “Sem dor”, intensidade por região e “Outro”) e a estrutura básica do Bundle exportado. Eles não substituem testes de integração com PostgreSQL nem a validação oficial FHIR.

`tests/submission.http.test.js` envia o formulário pelo parser real do Express (`application/x-www-form-urlencoded`), com a persistência substituída por um mock, e não precisa de banco. Ele cobre o envio com regiões de código numérico.

O grau de cada região é enviado em um campo plano `painIntensity_<código>` (ex.: `painIntensity_7`, `painIntensity_A`, `painIntensity_OTHER`). Não use `painIntensities[<código>]`: com colchetes, o parser do Express transforma códigos numéricos em índices de array, e a intensidade se perde.

## 11. Fora desta primeira base / próximos passos

- Autenticação e autorização por perfil; hoje o painel é público para quem alcançar a rota.
- Cadastro administrativo dos atletas; por enquanto os atletas são inseridos via banco/seed.
- Política formal de retenção e eliminação definitiva dos dados.
- Validação do Bundle com o validador HL7 e testes de interoperabilidade.
- Testes de integração end-to-end com PostgreSQL.
- Exportação/ingestão de dados de colete GPS (IoT), pipeline Python/Pandas, métricas e alertas.
- Layout mobile dedicado.
- Logs de auditoria e proteção CSRF para operações de escrita.

O documento original do projeto menciona wearable/IoT como requisito/riscos. Esta base não implementa ingestão de colete GPS, conforme o recorte inicial definido para construir primeiro os quatro fluxos do MVP. Vale alinhar a priorização com o professor para não comprometer os critérios de avaliação.
