# Smart Support Ticket Triage

AcmeCloud is a fictional support workspace for the ticket triage project. Phase 0 sets up the app shell, database, message broker, Spring AI connection and local models.

## Run locally

Start Docker Desktop in Linux container mode, then run from the project root.

```sh
docker compose up --build
```

Allow at least 8 GB of memory for Docker. On the first run, Docker downloads the service images and Ollama downloads the models. Named volumes retain the models, database and RabbitMQ data. The `ollama-init` container exits with code 0 after both model pulls finish. Compose uses local development defaults. Copy `.env.example` to `.env` if you want to override them.

If another app uses port 3000, 5432 or 8080, set `FRONTEND_PORT`, `POSTGRES_PORT` or `API_PORT` in `.env` to an available port.

| Open                                                | What to check                                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [App](http://localhost:3000)                        | The ticket shell, collapsible sidebar and light/dark toggle work. The toggle choice persists after reload.        |
| [API health](http://localhost:8080/actuator/health) | The API responds with `{"status":"UP"}`.                                                                          |
| [RabbitMQ management](http://localhost:15672)       | Sign in with `triage` / `triage_rabbit_password` by default. The triage, embedding and dead-letter queues appear. |

These commands check the startup message, installed models and database schema.

```sh
docker compose logs worker
docker compose exec ollama ollama list
docker compose exec db psql -U triage -d triage -c '\dt' -c '\dx vector'
```

Look for `Consumed hello message from ticket.triage` in the worker logs. Ollama should list `nomic-embed-text` and `llama3.2:3b` with the default settings. Flyway applies the initial schema and seeds five teams and eight category mappings. If you changed the database name or username, use those values in the `psql` command.

## Phase 0 architecture

```mermaid
flowchart LR
    Browser --> Nginx --> API
    API --> Postgres["PostgreSQL + pgvector"]
    API -->|hello| RabbitMQ --> Worker
    Worker --> Postgres
    API -. Spring AI configuration .-> Ollama
    Worker -. Spring AI configuration .-> Ollama
```

The API and worker share one Spring Boot image. The API serves HTTP and publishes a startup message. The worker consumes from RabbitMQ with its web server disabled. Nginx serves the React shell and proxies `/api/` to Spring Boot. See the [build specification](ticket-triage-spec-v2.md) for the remaining phases.

# ticket-triage-AI
