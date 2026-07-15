# Documentação Técnica — Clínica Viva Bem

Documentação dos componentes técnicos da aplicação: API de profissionais, sistema de agendamento, persistência em banco de dados e containerização.

---

## 1. Visão geral da arquitetura

```
┌─────────────────────────────────────────────────────────────┐
│                         Container "app"                      │
│  ┌────────────────────┐        ┌───────────────────────────┐ │
│  │   Frontend (SPA     │        │      Backend (Express)     │ │
│  │   multi-página)      │◄──────┤                             │ │
│  │  index.html          │  HTTP  │  server.js                 │ │
│  │  agendamento.html     │  REST  │  ├─ rotas /api/*           │ │
│  │  *.css / *.js         │       │  ├─ utils/cpf.js            │ │
│  │  (servidos como       │       │  └─ utils/availability.js  │ │
│  │   arquivos estáticos) │       └──────────────┬──────────────┘ │
│  └────────────────────┘                       │                │
└───────────────────────────────────────────────┼────────────────┘
                                                  │ mysql2 (pool)
                                                  ▼
                                   ┌───────────────────────────┐
                                   │      Container "db"        │
                                   │        MySQL 8.0            │
                                   │  professionals               │
                                   │  appointments                │
                                   └───────────────────────────┘
```

A aplicação segue uma arquitetura **cliente-servidor clássica de 3 camadas**:

1. **Apresentação:** HTML/CSS/JS puro (sem frameworks), servido como arquivos estáticos pelo próprio Express.
2. **Aplicação:** API REST em Node.js/Express, responsável pelas regras de negócio (disponibilidade de horários, validação de CPF, controle de conflitos).
3. **Dados:** MySQL 8.0, rodando em container separado, acessado via pool de conexões.

Os dois containers (`app` e `db`) são orquestrados pelo **Docker Compose**, formando uma rede interna isolada onde o `app` enxerga o banco pelo hostname `db`.

---

## 2. Stack tecnológica

| Camada | Tecnologia | Motivo da escolha |
|---|---|---|
| Runtime | Node.js 20 (Alpine) | Imagem leve, LTS |
| Framework HTTP | Express 4 | Simplicidade, minimalismo, maturidade |
| Driver de banco | `mysql2/promise` | Suporte nativo a `async/await` e *named placeholders* |
| Banco de dados | MySQL 8.0 | Definido pelo usuário; relacional, ACID, `InnoDB` com FKs |
| Frontend | HTML5 + CSS3 + JavaScript (Vanilla) | Requisito do projeto (sem frameworks) |
| Containerização | Docker + Docker Compose | Requisito do Projeto 04; reprodutibilidade de ambiente |
| Identificadores | `crypto.randomUUID()` | IDs de agendamento únicos sem depender de auto-incremento exposto |

Nenhuma dependência de build (webpack, babel, etc.) é necessária — o frontend é servido tal como está.

---

## 3. Estrutura de pastas

```
clinica-viva-bem-docker/
├── db/
│   └── init.sql              # DDL (schema) + DML (seed) — roda 1x na criação do volume do MySQL
├── public/                    # tudo aqui é servido como arquivo estático (express.static)
│   ├── index.html             # Projeto 02 — lista/filtra profissionais
│   ├── script.js
│   ├── agendamento.html       # Projeto 03 — fluxo de agendamento + consulta/cancelamento
│   ├── agendamento.js
│   ├── style.css              # estilos compartilhados (header, cards, grid)
│   ├── agendamento.css        # estilos específicos do fluxo de agendamento
│   └── images/professionals/  # fotos reais dos profissionais
├── utils/
│   ├── cpf.js                 # validação/formatação de CPF (dígitos verificadores)
│   └── availability.js        # geração de datas/horários disponíveis
├── db.js                      # pool de conexão MySQL + retry de conexão
├── server.js                  # definição das rotas Express (a "camada de aplicação")
├── Dockerfile                 # imagem da aplicação Node.js
├── docker-compose.yml         # orquestração dos containers app + db
├── .env.example                # variáveis de ambiente (usuário/senha do banco)
├── .dockerignore
├── package.json
└── README.md                  # guia de uso (instalação, deploy)
```

---

## 4. Modelo de dados

### Tabela `professionals`

| Coluna | Tipo | Observações |
|---|---|---|
| `id` | `INT AUTO_INCREMENT` | PK |
| `name` | `VARCHAR(150)` | Nome completo |
| `specialty` | `VARCHAR(100)` | Indexada (`idx_specialty`) — usada nos filtros |
| `crm` | `VARCHAR(50)` | Registro profissional (CRM/CRP/CRN/CREFITO) |
| `photo` | `VARCHAR(255)` | Caminho relativo do arquivo estático, ex: `/images/professionals/nome.jpg` |
| `bio` | `TEXT` | Descrição curta |

### Tabela `appointments`

| Coluna | Tipo | Observações |
|---|---|---|
| `id` | `CHAR(36)` | PK — UUID v4 gerado pela aplicação |
| `professional_id` | `INT` | FK → `professionals.id`, `ON DELETE CASCADE` |
| `patient_name` | `VARCHAR(150)` | Nome informado no formulário |
| `cpf` | `CHAR(11)` | Apenas dígitos (sem máscara), indexado (`idx_cpf`) |
| `appointment_date` | `DATE` | |
| `appointment_time` | `VARCHAR(5)` | Formato `HH:MM` |
| `status` | `ENUM('agendado','cancelado')` | Cancelamento é lógico (soft delete), não remove a linha |
| `created_at` | `DATETIME` | Default `CURRENT_TIMESTAMP` |
| `canceled_at` | `DATETIME` | `NULL` até o cancelamento |

**Índice composto** `idx_professional_date_time (professional_id, appointment_date, appointment_time)`: acelera a checagem de conflito de horário, que é executada a cada tentativa de agendamento.

**Por que soft delete no cancelamento?** Mantém histórico auditável (quem cancelou o quê e quando) e permite ao paciente ver agendamentos cancelados na consulta por CPF, em vez de simplesmente "sumirem".

---

## 5. Backend — `server.js`

### Camadas internas do arquivo

1. **Configuração:** instância do Express, middlewares (`cors`, `express.json`, `express.static`).
2. **Funções de acesso a dados:** `getAllProfessionals`, `getProfessionalById`, `getBookedSlots` — encapsulam as queries SQL, evitando repetição nas rotas.
3. **Rotas REST:** cada rota trata validação de entrada, chama a camada de dados/regra de negócio, e retorna JSON com o status HTTP apropriado.
4. **Bootstrap (`start()`):** aguarda o banco ficar disponível (`waitForDatabase`) antes de abrir a porta HTTP — evita que a aplicação aceite requisições sem conseguir atendê-las.

### Endpoints

| Método | Rota | Parâmetros | Descrição |
|---|---|---|---|
| `GET` | `/api/specialties` | — | Agrega `professionals` por especialidade (`GROUP BY`), retorna nome + contagem |
| `GET` | `/api/professionals` | `?specialty=&name=` | Lista com filtros opcionais combináveis (`WHERE` dinâmico) |
| `GET` | `/api/professionals/:id` | — | Detalhe de um profissional; `404` se não existir |
| `GET` | `/api/professionals/:id/availability` | — | Datas/horários livres nos próximos 14 dias úteis |
| `POST` | `/api/appointments` | body: `professionalId, patientName, cpf, date, time` | Cria agendamento com validação de CPF + checagem de conflito |
| `GET` | `/api/appointments` | `?cpf=` | Lista agendamentos (ativos e cancelados) de um paciente |
| `DELETE` | `/api/appointments/:id` | body: `cpf` | Cancela agendamento; exige CPF correspondente |

### Regras de negócio implementadas

- **Validação de CPF real** (`utils/cpf.js`): calcula os dois dígitos verificadores pelo algoritmo oficial (módulo 11) e rejeita sequências repetidas (`111.111.111-11` etc.), que passariam no cálculo mas não são CPFs válidos.
- **Geração de disponibilidade** (`utils/availability.js`): horários fixos (`08:00` até `17:00`, com intervalo de almoço entre `11:00` e `14:00`), para os próximos 14 dias corridos que caem em dia útil (sem sábado/domingo). Os horários já ocupados são removidos da lista antes de retornar ao cliente.
- **Prevenção de conflito de horário:** a criação de agendamento roda dentro de uma **transação** com `SELECT ... FOR UPDATE` sobre a linha do profissional, bloqueando concorrência: duas requisições simultâneas para o mesmo profissional/data/hora não conseguem, ambas, passar pela checagem de conflito e inserir — uma delas aguarda o lock e recebe `409 Conflict`.
- **Cancelamento protegido por CPF:** cancelar exige o CPF do paciente no corpo da requisição; se não bater com o CPF do agendamento, retorna `403 Forbidden`. Não há autenticação de usuário no sistema — o CPF funciona como um "segredo compartilhado" simples entre paciente e sistema.

---

## 6. Camada de dados — `db.js`

```js
mysql.createPool({ ... , charset: "utf8mb4" })
```

- **Pool de conexões** (não uma conexão única): suporta múltiplas requisições HTTP simultâneas sem serializar acesso ao banco.
- **`namedPlaceholders: true`**: permite escrever queries com `:nome` em vez de `?` posicional, o que deixa o SQL mais legível e menos sujeito a erro de ordem de parâmetros.
- **`dateStrings: true`**: o driver retorna colunas `DATE` como string `"YYYY-MM-DD"` em vez de objeto `Date` do JavaScript — evita bugs de fuso-horário na conversão implícita.
- **`charset: "utf8mb4"`**: necessário para caracteres acentuados (português) e emojis serem armazenados/lidos corretamente; sem isso, o cliente MySQL pode negociar `latin1` e corromper nomes como "Clínica" → "ClÃ­nica".
- **`waitForDatabase()`**: tenta conectar (via `ping()`) até 15 vezes, com 2s de intervalo, antes de desistir. Resolve a condição de corrida em que o container `app` sobe mais rápido que o `db` fica pronto para aceitar conexões — mesmo com `depends_on: condition: service_healthy` no Compose, é uma segunda camada de segurança.

---

## 7. Frontend

### `index.html` + `script.js` (Projeto 02)

Fluxo simples de *fetch + render*:
1. Ao carregar, busca `/api/specialties` (popula o `<select>` de filtro) e `/api/professionals` (lista completa).
2. Mudança no filtro de especialidade ou digitação no campo de busca dispara nova requisição a `/api/professionals` com os query params correspondentes.
3. Busca por nome usa **debounce de 300ms** para não disparar uma requisição a cada tecla digitada.

### `agendamento.html` + `agendamento.js` (Projeto 03)

Fluxo em 3 passos, guiado pelo estado da UI (nenhuma biblioteca de gerenciamento de estado — apenas variáveis JS no escopo do módulo):

1. **Especialidade → Profissional:** o segundo `<select>` só é populado (e habilitado) depois que uma especialidade é escolhida, filtrando a lista de profissionais já carregada em memória.
2. **Disponibilidade:** ao escolher o profissional, busca `/api/professionals/:id/availability` e renderiza um card por dia, com botões para cada horário livre.
3. **Confirmação:** ao clicar num horário, exibe o formulário de nome/CPF; o envio faz `POST /api/appointments` e, em caso de sucesso, recarrega a disponibilidade (o horário reservado desaparece da lista para outros usuários).

Uma seção separada (**"Meus agendamentos"**) permite consultar por CPF (`GET /api/appointments?cpf=`) e cancelar (`DELETE /api/appointments/:id`) agendamentos ativos, com confirmação via `window.confirm` antes de cancelar.

**Máscara de CPF:** implementada em JS puro (`maskCPF`), formatando `000.000.000-00` conforme o usuário digita, sem biblioteca externa.

### CSS

- Variáveis CSS (`:root { --primary: ...; }`) centralizam a paleta de cores, facilitando reskin.
- `object-fit: cover` + `object-position: top center` nos cards de profissional: garante que fotos verticais sejam recortadas preservando o rosto (que fica na parte superior da foto), em vez de cortar pelo centro.

---

## 8. Infraestrutura — Docker

### `Dockerfile` (imagem da aplicação)

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

- Imagem `alpine`: reduz tamanho final da imagem.
- `COPY package*.json` antes do `COPY . .`: aproveita o **cache de camadas** do Docker — se o código mudar mas as dependências não, o `npm install` não roda de novo no rebuild.
- `--omit=dev`: não instala dependências de desenvolvimento na imagem de produção.

### `docker-compose.yml`

Dois serviços:

- **`db`** (`mysql:8.0`): monta `db/init.sql` em `/docker-entrypoint-initdb.d/`, que o MySQL executa **automaticamente, mas apenas na primeira inicialização do volume** `db_data`. Tem `healthcheck` via `mysqladmin ping`.
- **`app`**: `build: .` (usa o Dockerfile local), depende do `db` com `condition: service_healthy` (só sobe depois que o healthcheck do banco passar), recebe as credenciais do banco via variáveis de ambiente.

**Volume nomeado `db_data`**: persiste os dados do MySQL entre `docker compose down`/`up`. Só é removido explicitamente com `docker compose down -v` — ponto importante, pois o `init.sql` **não** roda de novo enquanto esse volume existir, mesmo que o arquivo seja alterado.

### Variáveis de ambiente

Definidas em `.env` (não versionado; ver `.env.example`) e injetadas no `docker-compose.yml` com fallback (`${DB_NAME:-clinica_viva_bem}`), permitindo rodar sem `.env` usando valores padrão.

---

## 9. Decisões técnicas e trade-offs

| Decisão | Alternativa considerada | Motivo |
|---|---|---|
| Cancelamento via `status` (soft delete) | `DELETE` físico da linha | Preserva histórico/auditoria |
| CPF como identificador de "posse" do agendamento | Login com senha | Escopo do projeto não previa autenticação de pacientes |
| `SELECT ... FOR UPDATE` em vez de `UNIQUE` constraint | Constraint única em `(professional_id, date, time)` | A constraint sozinha resolveria o conflito, mas retornaria um erro genérico de banco; a transação permite uma mensagem de erro amigável (`409` com texto claro) antes de tentar o `INSERT` |
| Horários fixos por profissional (mesma agenda para todos) | Agenda individual configurável por profissional | Fora do escopo definido no enunciado do projeto; ponto natural de evolução futura |
| Frontend sem framework | React/Vue | Requisito explícito do projeto |
| MySQL | PostgreSQL | Escolha do usuário |

---

## 10. Possíveis evoluções

- Autenticação (profissionais/administradores) para gerenciar a própria agenda.
- Agenda individual por profissional (dias/horários de atendimento configuráveis).
- Notificações por e-mail/SMS ao criar ou cancelar um agendamento.
- Paginação nos endpoints de listagem (hoje retornam a lista completa).
- Testes automatizados (hoje a validação foi feita manualmente via `curl` durante o desenvolvimento).
