# Smart Support Ticket Triage

AcmeCloud is a fictional support workspace for AI-assisted support triage. Tickets are saved immediately, then a worker classifies them, suggests their priority, and routes them to the category's mapped team when confidence is high.

## Run locally

Start Docker Desktop in Linux container mode, then run from the project root.

```sh
docker compose up --build
```

Allow at least 8 GB of memory for Docker. On the first run, Docker downloads the service images and Ollama downloads the models. Named volumes retain the models, database and RabbitMQ data. The `ollama-init` container exits with code 0 after both model pulls finish. Compose uses local development defaults. Copy `.env.example` to `.env` if you want to override them.

If another app uses port 3000, 5432 or 8080, set `FRONTEND_PORT`, `POSTGRES_PORT` or `API_PORT` in `.env` to an available port. Set `CHAT_MODEL=llama3.2:1b` for a smaller CPU-only model.

| Open                                                | What to check                                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [Agent workspace](http://localhost:3000/tickets)    | Sign in, filter and page through the queue, and open a ticket.                                                    |
| [Requester form](http://localhost:3000/submit)      | Submit without signing in and receive a ticket number.                                                            |
| [Ticket search](http://localhost:3000/search)       | Compare semantic and keyword results for the same query.                                                          |
| [API health](http://localhost:8080/actuator/health) | The API responds with `{"status":"UP"}`.                                                                          |
| [Swagger UI](http://localhost:8080/swagger-ui.html) | Call login to get a JWT, then use **Authorize** for authenticated endpoints.                                      |
| [RabbitMQ management](http://localhost:15672)       | Sign in with `triage` / `triage_rabbit_password` by default. The triage, embedding and dead-letter queues appear. |
| Open                                                | What to check                                                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [Agent workspace](http://localhost:3000/tickets)    | Sign in, filter and page through the queue, and open a ticket.                                                    |
| [Requester form](http://localhost:3000/submit)      | Submit without signing in and receive a ticket number.                                                            |
| [API health](http://localhost:8080/actuator/health) | The API responds with `{"status":"UP"}`.                                                                          |
| [Swagger UI](http://localhost:8080/swagger-ui.html) | Call login to get a JWT, then use **Authorize** for authenticated endpoints.                                      |
| [RabbitMQ management](http://localhost:15672)       | Sign in with `triage` / `triage_rabbit_password` by default. The triage, embedding and dead-letter queues appear. |

These commands check worker activity, installed models and database schema.

```sh
docker compose logs worker
docker compose exec ollama ollama list
docker compose exec db psql -U triage -d triage -c '\dt' -c '\dx vector'
```

After submitting a ticket, the worker logs its ticket ID and triage run. Ollama should list `nomic-embed-text` and `llama3.2:3b` with the default settings. Flyway applies the schema and seeds five teams and eight category mappings. If you changed the database name or username, use those values in the `psql` command.

## Demo sign-in

The sign-in page has shortcuts for three local accounts. Their default password is `Passw0rd!`.

| Role      | Email                           |
| --------- | ------------------------------- |
| Agent     | `agent.identity@acmecloud.test` |
| Team lead | `lead.identity@acmecloud.test`  |
| Admin     | `admin@acmecloud.test`          |

Each team has a lead and two agents. `DEMO_PASSWORD` sets the password for accounts when they are first seeded. Set `DEMO_SIGN_IN=false` to hide the shortcuts. JWTs expire after eight hours. Set a private `JWT_SECRET` of at least 32 UTF-8 bytes to keep a signing key across API restarts. With the default empty setting, restarting the API requires a fresh sign-in.

The first startup imports 400 labeled sample tickets if the ticket table is empty. A restart preserves existing tickets. The held-out evaluation and demo CSVs are kept in application resources. The queue supports status, category, priority, urgency, team, assignee, title search, sorting and pagination. New tickets can be edited while their status is `NEW`. Only admins can delete new tickets or change category mappings.

## Embeddings and search

The API queues missing ticket IDs through `ticket.embed` after startup seeding. New tickets and edits to ticket text go through `ticket.triage` after the database commit. The worker loads each ticket, generates its embedding with Ollama, and stores the 768-dimensional vector and model name in PostgreSQL. Tickets can be submitted while indexing runs. The app shows indexing progress and RabbitMQ shows the queue depth. Three failed embedding attempts send a job to `ticket.embed.dlq`. Restarting the API queues missing vectors again.

Search for `can't log in` in both modes to compare retrieval based on meaning with PostgreSQL full-text matching. Press Ctrl/Cmd+K or / in the workspace to search from the command palette. Ticket detail shows scored similar tickets and relevant past resolutions. A cosine similarity of at least 0.75 qualifies as similar by default, and at least 0.76 is flagged as a likely duplicate. The flag is a suggestion for review. Changes to `SIMILAR_THRESHOLD` or `DUPLICATE_THRESHOLD` take effect after restart using the saved vectors.

For `nomic-embed-text`, documents use the `search_document:` prefix and queries use `search_query:`. Document input is the title and description, trimmed to 2,000 characters. The existing schema expects 768 dimensions. Selecting another model with the same dimension queues a fresh backfill at startup. Keyword search stays available when Ollama is unavailable.

## Triage and assignment

The default `HYBRID` strategy combines the votes of seven labeled neighbors with a structured Ollama response. The worker validates model output and applies priority and urgency rules. When the chat model fails, the hybrid strategy uses available neighbor evidence and rules. The fallback starts outages at P2, feature requests at P4, and other categories at P3. When three similar requester tickets form a cluster within 30 minutes, the incident rule raises priority to P1.

At 80% confidence the worker routes the ticket automatically. Otherwise it sends suggestions to Needs review. Agents can accept or override them and confirm a label for future votes. Agents can claim tickets of their own team, while team leads can assign a team member. The detail page shows the evidence, field feedback, similar tickets, and past resolutions.

The worker records each prediction and acknowledges the message after saving the outcome. A claim ID lets a RabbitMQ redelivery resume its own work. Three failed attempts send a job to the triage dead-letter queue. Failed tickets can be retried from the detail page, and the API periodically checks for stalled tickets.

The Docker checks on 6 December 2026 covered interruption after a worker claimed a ticket, duplicate delivery, and submission during an Ollama outage followed by retry. They also verified P1 escalation and the incident banner for three related reports. A later prediction used a human-confirmed label, and the team change appeared in analytics.

## Demo walkthrough

1. Open the requester form and submit a password-reset or sign-in problem. The form returns a ticket number.
2. Sign in as the Identity agent and open the ticket. Watch its status, then use the evidence strip to open a similar labeled ticket. Switch between semantic and keyword search for the same query.
3. Sign in as the admin, open **Demo**, and send four sample tickets. The first four describe the same dashboard outage. Watch the queue for the incident banner and P1 escalation.
4. Sign in as `lead.sre@acmecloud.test`, open **Team**, and assign a routed incident ticket. The assigned agent can release it back to the team. Use the account menu to change availability.
5. As admin, change a predicted category and team. Open **Analytics** to see the feedback reflected in category confusions and team moves. Open **Evaluation** to compare strategies, thresholds, retrieval recall and latency.

Press **J** or **K** in the queue to focus a ticket, **Enter** to open it, **A** to accept suggestions, **M** to claim an eligible ticket, and **?** for keyboard help. Accepting suggestions offers an undo for five seconds.

[Watch the short demo GIF](docs/triage-demo.gif)

![Ticket queue showing a live outage incident](docs/incident-queue.webp)

![Ticket detail showing similar-ticket evidence for a sign-in problem](docs/ticket-evidence.webp)

Chrome Lighthouse scored the ticket queue and ticket detail 100 for accessibility in both light and dark themes. The walkthrough also covered keyboard navigation, accept and undo, claim and release, reduced motion, and recovery guidance when the API is unreachable.

On 6 December 2026, `docker compose up --build -d` started a fresh checkout with empty PostgreSQL and RabbitMQ volumes, the cached CPU demo models, and alternate local ports. The worker indexed all 400 seed tickets. Admin sign-in, the public requester form, and the RabbitMQ queues passed the startup checks.

The v2 recheck covered field-level validation, role and team restrictions, queue filters, assignment, resolution, and duplicate feedback. RabbitMQ acknowledged two replayed messages without producing another prediction and sent an invalid diagnostic message through the triage dead-letter queue.

## Evaluation

Run the benchmark as admin after indexing reaches 400 tickets. The 120 held-out examples are classified in memory against labeled seed vectors. The report evaluates all three strategies against the same examples, counts missing predictions as incorrect and shows how many model responses passed validation. Auto-route precision measures whether the assigned team is correct. The duplicate sweep scores held-out document pairs by cosine similarity. Semantic search and PostgreSQL full-text search both use the held-out titles as queries and compare recall in the top five results.

The local CPU benchmark uses `nomic-embed-text` and `qwen2.5:0.5b`. To reproduce the model settings, add these values to `.env` and restart the stack.

```dotenv
CHAT_MODEL=qwen2.5:0.5b
OLLAMA_CPU_THREADS=2
OLLAMA_REPACK_WEIGHTS=1
OLLAMA_READ_TIMEOUT=90s
```

### Recorded results

Docker evaluation run 3 completed on 6 December 2026. It used all 120 held-out tickets and seven neighbors from the 400 labeled seed tickets. The chat model returned 119 valid predictions. Hybrid used kNN for the remaining ticket.

| Strategy | Category accuracy | Category macro F1 | Team accuracy | Exact priority | Priority within one level | Urgency F1 | Auto-route coverage | Auto-route team precision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| kNN only | 71.7% | 70.2% | 80.0% | 68.3% | 95.8% | 0.0% | 46.7% | 92.9% |
| LLM only | 20.8% | 8.9% | 37.5% | 9.2% | 18.3% | 16.9% | 0.0% | — |
| Hybrid | 59.2% | 59.1% | 69.2% | 10.0% | 19.2% | 16.9% | 42.5% | 94.1% |

At the retained auto-route threshold of 0.80, Hybrid routed 51 tickets and selected the correct team for 48. At 0.85, it would route 45 tickets and select the correct team for 43. On this dataset, kNN had the highest overall category and team accuracy. The small chat model marked every ticket it classified as urgent, which yielded 9.2% urgency precision.

The selected duplicate threshold of 0.76 produced the highest F1 in the sweep at 91.3%. It found 68 of 78 labeled pairs, with 95.8% precision and 87.2% recall. The previous threshold of 0.90 found 5 pairs at 100% precision. Semantic retrieval recalled 94.9% of the labeled duplicate matches in its top five results. PostgreSQL keyword search recalled 3.8% with the same queries.

| Latency on the local CPU | p50 | p95 |
| --- | ---: | ---: |
| Ticket embedding | 201 ms | 574 ms |
| Chat model | 6,364 ms | 11,014 ms |
| Total triage | 6,641 ms | 11,744 ms |

## Architecture

```mermaid
flowchart LR
    Browser --> Nginx --> API
    API --> Postgres["PostgreSQL + pgvector"]
    API -->|Ticket IDs| RabbitMQ --> Worker
    Worker --> Postgres
    API -. Spring AI configuration .-> Ollama
    Worker -. Spring AI configuration .-> Ollama
```

The API and worker share one Spring Boot image. The API serves HTTP and the worker consumes RabbitMQ jobs with its web server disabled. Nginx serves the React workspace and proxies `/api/` to Spring Boot. See the [build specification](ticket-triage-spec-v2.md) and [working instructions](instructions.md).
