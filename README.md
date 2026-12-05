# Smart Support Ticket Triage

AcmeCloud is a fictional support workspace for the ticket triage project. Phase 1 adds role-based sign-in, a filterable ticket queue, internal ticket management, and a public request form.

## Run locally

Start Docker Desktop in Linux container mode, then run from the project root.

```sh
docker compose up --build
```

Allow at least 8 GB of memory for Docker. On the first run, Docker downloads the service images and Ollama downloads the models. Named volumes retain the models, database and RabbitMQ data. The `ollama-init` container exits with code 0 after both model pulls finish. Compose uses local development defaults. Copy `.env.example` to `.env` if you want to override them.

If another app uses port 3000, 5432 or 8080, set `FRONTEND_PORT`, `POSTGRES_PORT` or `API_PORT` in `.env` to an available port.

| Open                                                | What to check                                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [Agent workspace](http://localhost:3000/tickets)    | Sign in, filter and page through the queue, and open a ticket.                                                    |
| [Requester form](http://localhost:3000/submit)      | Submit without signing in and receive a ticket number.                                                            |
| [API health](http://localhost:8080/actuator/health) | The API responds with `{"status":"UP"}`.                                                                          |
| [Swagger UI](http://localhost:8080/swagger-ui.html) | Call login to get a JWT, then use **Authorize** for authenticated endpoints.                                      |
| [RabbitMQ management](http://localhost:15672)       | Sign in with `triage` / `triage_rabbit_password` by default. The triage, embedding and dead-letter queues appear. |

These commands check the startup message, installed models and database schema.

```sh
docker compose logs worker
docker compose exec ollama ollama list
docker compose exec db psql -U triage -d triage -c '\dt' -c '\dx vector'
```

Look for `Consumed hello message from ticket.triage` in the worker logs. Ollama should list `nomic-embed-text` and `llama3.2:3b` with the default settings. Flyway applies the initial schema and seeds five teams and eight category mappings. If you changed the database name or username, use those values in the `psql` command.

## Demo sign-in

The sign-in page has shortcuts for three local accounts. Their default password is `Passw0rd!`.

| Role      | Email                           |
| --------- | ------------------------------- |
| Agent     | `agent.identity@acmecloud.test` |
| Team lead | `lead.identity@acmecloud.test`  |
| Admin     | `admin@acmecloud.test`          |

Each team has a lead and two agents. `DEMO_PASSWORD` sets the password for accounts when they are first seeded. Set `DEMO_SIGN_IN=false` to hide the shortcuts. JWTs expire after eight hours. Set a private `JWT_SECRET` of at least 32 UTF-8 bytes to keep a signing key across API restarts. With the default empty setting, restarting the API requires a fresh sign-in.

The first startup imports 400 labeled sample tickets if the ticket table is empty. A restart preserves existing tickets. The held-out evaluation and demo CSVs are kept in application resources for later phases. The queue supports status, category, priority, urgency, team, assignee, title search, sorting and pagination. New tickets can be edited while their status is `NEW`. Only admins can delete new tickets or change category mappings.

## Architecture

```mermaid
flowchart LR
    Browser --> Nginx --> API
    API --> Postgres["PostgreSQL + pgvector"]
    API -->|hello| RabbitMQ --> Worker
    Worker --> Postgres
    API -. Spring AI configuration .-> Ollama
    Worker -. Spring AI configuration .-> Ollama
```

The API and worker share one Spring Boot image. The API serves HTTP and publishes a startup smoke message. The worker consumes it with its web server disabled. Nginx serves the React workspace and proxies `/api/` to Spring Boot. Embedding and ticket triage jobs are scheduled for later phases. See the [build specification](ticket-triage-spec-v2.md) and [working instructions](instructions.md).
