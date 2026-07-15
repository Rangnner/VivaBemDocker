# Clínica Viva Bem — Projeto 04: Banco de Dados + Containers

A mesma aplicação do Projeto 03 (agendamento de consultas), agora com:

- **Armazenamento em MySQL** (em vez dos arquivos JSON locais)
- **Infraestrutura via Docker** (aplicação + banco de dados em containers, orquestrados com Docker Compose)

## Pré-requisitos

- [Docker](https://docs.docker.com/get-docker/) e [Docker Compose](https://docs.docker.com/compose/install/) instalados (o Docker Desktop já inclui os dois).

## Como colocar no ar

1. **Extraia o projeto** em uma pasta no seu computador e abra um terminal nela.

2. **(Opcional) copie o arquivo de variáveis de ambiente:**

   ```bash
   cp .env.example .env
   ```

   Você pode editar o `.env` para trocar usuário/senha do banco. Se pular esse passo, os valores padrão do `.env.example` já são usados automaticamente pelo `docker-compose.yml`.

3. **Suba os containers:**

   ```bash
   docker compose up --build
   ```

   (em versões mais antigas do Docker, o comando é `docker-compose up --build`)

   Isso vai:
   - Baixar a imagem do MySQL 8.0 e subir o container do banco (`db`)
   - Rodar automaticamente o script `db/init.sql`, criando as tabelas e populando os 10 profissionais de exemplo (**apenas na primeira subida** — se o volume do banco já existir, o script não roda de novo)
   - Construir a imagem da aplicação Node.js e subir o container `app`, aguardando o banco ficar saudável antes de iniciar

4. **Acesse a aplicação:** abra `http://localhost:3000` no navegador.

5. **Para rodar em segundo plano** (sem travar o terminal):

   ```bash
   docker compose up --build -d
   ```

   Para ver os logs depois:

   ```bash
   docker compose logs -f app
   ```

6. **Para parar tudo:**

   ```bash
   docker compose down
   ```

   Isso mantém os dados do banco salvos no volume `db_data`. Para apagar também os dados e recomeçar do zero:

   ```bash
   docker compose down -v
   ```

## Como testar sem Docker (rodando localmente)

Se preferir rodar a aplicação direto na sua máquina, sem containers, com um MySQL já instalado localmente:

```bash
npm install

# rode o script de criação de tabelas/dados no seu MySQL
mysql -u root -p seu_banco < db/init.sql

# defina as variáveis de ambiente apontando para o seu MySQL
export DB_HOST=127.0.0.1
export DB_PORT=3306
export DB_USER=seu_usuario
export DB_PASSWORD=sua_senha
export DB_NAME=seu_banco

npm start
```

## Endpoints da API

Os mesmos do Projeto 03 (a lógica de negócio não muda, só a camada de dados):

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/specialties` | Lista especialidades com contagem de profissionais |
| GET | `/api/professionals?specialty=&name=` | Lista/filtra profissionais |
| GET | `/api/professionals/:id` | Detalhe de um profissional |
| GET | `/api/professionals/:id/availability` | Datas/horários disponíveis (14 dias úteis) |
| POST | `/api/appointments` | Cria agendamento (`professionalId`, `patientName`, `cpf`, `date`, `time`) |
| GET | `/api/appointments?cpf=` | Lista agendamentos por CPF |
| DELETE | `/api/appointments/:id` | Cancela agendamento (requer `cpf` no corpo) |

## O que mudou em relação ao Projeto 03

| | Projeto 03 | Projeto 04 |
|---|---|---|
| Armazenamento | Arquivos JSON locais | MySQL 8.0 |
| Infraestrutura | `node server.js` direto | Containers Docker (app + db) via Compose |
| Concorrência | Sem proteção real contra corrida | Transação com `SELECT ... FOR UPDATE` ao criar agendamento |
| Setup do banco | N/A | Script `db/init.sql` executado automaticamente pelo container do MySQL |

## Estrutura do projeto

```
clinica-viva-bem-docker/
├── db/
│   └── init.sql               # schema (professionals, appointments) + dados iniciais
├── public/                    # mesmo frontend HTML/CSS/JS do Projeto 03
│   ├── index.html
│   ├── agendamento.html
│   ├── style.css
│   ├── agendamento.css
│   ├── script.js
│   └── agendamento.js
├── utils/
│   ├── cpf.js                  # validação/formatação de CPF
│   └── availability.js         # geração de datas/horários disponíveis
├── db.js                       # pool de conexão MySQL (com retry de conexão)
├── server.js                   # servidor Express + rotas da API (agora via MySQL)
├── Dockerfile                  # imagem da aplicação Node.js
├── docker-compose.yml          # orquestração app + MySQL
├── .env.example                # variáveis de ambiente do banco
├── .dockerignore
└── package.json
```

## Fotos dos profissionais

As fotos ficam em `public/images/professionals/` e são servidas como arquivos estáticos pelo Express. O caminho de cada foto é armazenado na coluna `photo` da tabela `professionals` (veja `db/init.sql`), por exemplo `/images/professionals/carlos-eduardo-lima.jpg`.

Para trocar uma foto:
1. Substitua o arquivo correspondente em `public/images/professionals/` (mantenha o mesmo nome, ou atualize o caminho no `db/init.sql`)
2. Se o banco já existir (volume do Docker já criado), rode um `UPDATE` manual, pois o `init.sql` só roda automaticamente na primeira subida:
   ```sql
   UPDATE professionals SET photo = '/images/professionals/novo-arquivo.jpg' WHERE id = 1;
   ```

## Notas técnicas

- A criação de agendamento usa uma **transação com `SELECT ... FOR UPDATE`** para evitar que duas pessoas reservem o mesmo horário ao mesmo tempo (condição de corrida).
- O container da aplicação espera o MySQL ficar saudável (`healthcheck` do Compose) e ainda tenta reconectar por conta própria (`db.js`) caso o banco demore um pouco mais para aceitar conexões.
- Os dados persistem no volume Docker `db_data` entre reinicializações (`docker compose down` sem `-v`).
