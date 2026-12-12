# Routewell

![Routewell](frontend/src/assets/brand/logo/routewell-logo.svg)

Routewell is a support workspace for AI-assisted support triage. AcmeCloud remains the fictional customer product in demo tickets and help articles. Tickets are saved immediately, then a worker classifies them, suggests their priority, and routes them to the category's mapped team when confidence is high.

## Routewell interface

The public site, sign-in pages, and requester portal use the supplied Routewell design: a layered SVG city hero, request trackers, service tiles, a skyline closing band, responsive navigation, and scroll animations that respect reduced motion. The agent workspace keeps its existing layout and light/dark themes, with Routewell logos, icons, titles, and brand colours.

Both hero request trackers use the original smooth animation: 850ms line fills with staggered status-ring and checkmark fades. Reduced motion shows their final states immediately.

Logos, icons, hero layers, and the closing skyline live in `frontend/src/assets/brand/` and are imported by React and CSS. Vite gives the assets cacheable build filenames. Browser icons, the manifest, and the share image live in `frontend/public/`. Both fonts are self-hosted. Non-home screens and the animation engine load separately to keep the first render small; the hero headline appears immediately. The app has no dependency on the original UI kit folder.

See the [implementation guide](docs/routewell/UI-SPEC.md), [approved reference](docs/routewell/hero-reference.png), and [validation and screenshots](docs/routewell/QA.md). Demo article copy, sample tickets, demo credentials, existing storage keys, and API behaviour are preserved.

## Run locally

Start Docker Desktop in Linux container mode, then run from the project root.

```sh
docker compose up --build
```

Allow at least 8 GB of memory for Docker. On the first run, Docker downloads the service images and Ollama downloads the models. Named volumes retain the models, database and RabbitMQ data. The `ollama-init` container retries a failed model pull once and exits with code 0 after both model pulls finish. If initialization still fails, use `docker compose logs ollama-init` to check the cause before rerunning Compose. Copy `.env.example` to `.env` to override the local development defaults.

If another app uses port 3000, 5432 or 8080, set `FRONTEND_PORT`, `POSTGRES_PORT` or `API_PORT` in `.env` to an available port. Ollama uses two CPU threads by default to limit contention during indexing. Change `OLLAMA_CPU_THREADS` to suit your machine, or set `CHAT_MODEL=llama3.2:1b` for a smaller model.

The frontend starts after the API finishes startup and seeds the demo accounts. Ticket indexing continues in the background.

| Open | What to check |
| --- | --- |
| [Routewell](http://localhost:3000/) | Browse services, see the request tracker, and look for help. |
| [Help center](http://localhost:3000/help) | Search 12 articles across five topics, open an article, and vote on whether it helped. |
| [Contact](http://localhost:3000/contact) | Find support hours and placeholder contact details. |
| [My requests](http://localhost:3000/portal) | Sign in as a requester to search, filter, and follow your support requests. |
| [Raise a request](http://localhost:3000/portal/new) | Send a request and receive a reference number. |
| [Account](http://localhost:3000/portal/account) | Change a requester name or password. |
| [Agent workspace](http://localhost:3000/app/tickets) | Sign in as staff, filter and page through the queue, and open a ticket. |
| [Ticket search](http://localhost:3000/app/search) | Compare semantic and keyword results for the same query. |
| [Manage help articles](http://localhost:3000/app/admin/help) | Create drafts, edit articles, and publish them as an admin. |
| [Manage service notices](http://localhost:3000/app/admin/announcements) | Create, activate, and end notices as an admin. |
| [API health](http://localhost:8080/actuator/health) | The API responds with `{"status":"UP"}`. |
| [Swagger UI](http://localhost:8080/swagger-ui.html) | Sign in to get a JWT, then use **Authorize** for authenticated endpoints. |
| [RabbitMQ management](http://localhost:15672) | Sign in with `triage` / `triage_rabbit_password` by default. |

The public site includes a services section at `/#services`, a help center with shareable search and topic filters, and article pages under `/help/:slug`. The API seeds 12 articles from `backend/src/main/resources/data/help_articles.csv`. Help search uses pgvector with PostgreSQL full-text fallback. Try searching for `can't log in` to find sign-in and password articles. Active service notices appear on the home page and in the requester portal. Contact details are placeholders.

The raise form suggests up to three articles after a short pause in typing. **This answered my question** clears the draft without creating a ticket, and admins can see how often requesters chose it in **Analytics**. Draft summary, details, and impact survive page reloads in the same browser tab. Files remain with the open form and can be reattached after a reload.

Admins can save articles as drafts, publish or unpublish them, and manage service notices. Article saves queue a RabbitMQ `article.embed` job after commit. The existing worker stores vectors in the article index, and startup queues any missing vectors. Three failed attempts send a job to `article.embed.dlq`. Unpublished articles are visible only in the admin workspace. Resolving a primary request sends its public resolution message to linked duplicates and resolves them in the same transaction. A reopened duplicate without a team inherits routing from its original request and notifies that team's leads.

[Portal demo GIF](docs/portal-phase-5-demo.gif) · [Semantic help search](docs/portal-phase-5-help-search.webp) · [Suggested articles](docs/portal-phase-5-suggestions.webp) · [Suggested articles on a phone](docs/portal-phase-5-suggestions-mobile.webp) · [Admin article library](docs/portal-phase-5-article-admin.webp)

The Phase 5 mobile Lighthouse run scored 100 for accessibility on Home, Help Center, and My Requests, with performance scores of 93, 92, and 85 respectively. Browser smoke checks covered those pages, request detail, and the raise form at 360, 768, and 1280 pixels.

[Phase 2 home page on desktop](docs/portal-phase-2-home.png) · [Phase 2 help center on a phone](docs/portal-phase-2-help-mobile.png)

Requesters can submit and track requests, attach files, reply to support, and cancel open requests. Staff can send public replies, add internal notes, and resolve a request with a message to the customer. The notification bell refreshes every 20 seconds while the page is active. After resolution, requesters can confirm closure, reopen within the configured window, or rate their support once. Administrators see satisfaction ratings in **Analytics**.

The API stores attachments on the `uploads` volume. Each request or reply accepts up to five files of 5 MB each by default. Supported files include PNG, JPEG, GIF, WebP, PDF, UTF-8 text, logs, CSV and JSON. Upload validation checks the file extension and contents, including the document structure for PDFs. Configure the limits with `MAX_FILE_MB` and `MAX_FILES_PER_MESSAGE`. Set `REOPEN_DAYS` to change the 14-day reopen window or `AUTO_CLOSE_DAYS` to change the seven-day automatic closure delay. The closure job checks once a minute by default (`AUTO_CLOSE_INTERVAL_MS`). Unsent uploads expire after one hour.

[Phase 4 screenshot attachment](docs/portal-phase-4-attachments.png) · [Phase 4 notification bell](docs/portal-phase-4-notifications.png) · [Phase 4 mobile rating](docs/portal-phase-4-rating-mobile.png)

[Phase 3 My requests on desktop](docs/portal-phase-3-my-requests.png) · [Phase 3 request detail on a phone](docs/portal-phase-3-request-detail-mobile.png)

The legacy `/submit` URL goes to `/portal/new` through sign-in. Staff can create tickets at `/app/tickets/new`. Existing staff URLs redirect to their equivalents under `/app`. Legacy tickets retain an empty requester ID.

[Phase 1 screenshots](docs/portal-phase-1-requests.png) · [Phase 1 mobile account](docs/portal-phase-1-account-mobile.png)

These commands check worker activity, installed models and database schema.

```sh
docker compose logs worker
docker compose exec ollama ollama list
docker compose exec db psql -U triage -d triage -c '\dt' -c '\dx vector'
```

After submitting a ticket, the worker logs its ticket ID and triage run. Ollama should list `nomic-embed-text` and `llama3.2:3b` with the default settings. Flyway applies the schema and seeds five teams and eight category mappings. If you changed the database name or username, use those values in the `psql` command.

## Demo sign-in

The sign-in page has shortcuts for local requester and staff accounts. Their default password is `Passw0rd!`.

| Role      | Email                           |
| --------- | ------------------------------- |
| Agent     | `agent.identity@acmecloud.test` |
| Team lead | `lead.identity@acmecloud.test`  |
| Admin     | `admin@acmecloud.test`          |
| Requester | `ravi@customer.test`, `anu@customer.test`, `sam@customer.test` |

Each team has a lead and two agents. `DEMO_PASSWORD` sets the password for accounts when they are first seeded. Set `DEMO_SIGN_IN=false` to hide the shortcuts. JWTs expire after 12 hours by default (`JWT_EXPIRY_HOURS`). Accounts lock for 15 minutes after five failed sign-ins by default (`LOGIN_MAX_ATTEMPTS`). Set a private `JWT_SECRET` of at least 32 UTF-8 bytes to keep a signing key across API restarts. With the default empty setting, restarting the API requires a fresh sign-in.

The first startup imports 400 labeled sample tickets if the ticket table is empty. With demo sign-in enabled, the API also adds ten requests across the demo requester accounts. A restart preserves existing tickets and requests. The held-out evaluation and demo CSVs are kept in application resources. The queue supports status, category, priority, urgency, team, assignee, title search, sorting and pagination. Use the **Customer replied** filter to find requests with a reply awaiting staff. Staff-created tickets can be edited while their status is `NEW`. Only admins can delete new staff-created tickets or change category mappings.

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

1. Open `/submit`, sign in as `ravi@customer.test`, and raise a request titled `Can't sign in after changing my password, keeps saying session expired`. Describe what happened and keep the request number. Open **My requests** to see the tracker.
2. Sign in as staff in a separate browser window. Find the ticket by its title in **Tickets**. After triage, open the evidence strip and past resolutions. Confirm its team and assign it. In **Conversation**, send a public reply with **Wait for customer** checked. Reply from the requester portal and check **Customer replied** in the staff queue.
3. Open RabbitMQ management to see the triage queue, then open the staff command palette and search `authentication failing`. Open the full results and select **Keyword** to compare the same query.
4. Sign in as admin, open **Demo**, and send four sample tickets about the same dashboard outage. Open **View ticket queue** and watch for the incident banner and P1 escalation. Return to **Demo** to see the batch progress. Confirm the SRE team if the ticket is still in **Needs review**.
5. Sign in as `lead.sre@acmecloud.test`, open **Team**, and assign a routed incident ticket using the workload dropdown. Sign in as the assigned agent and select **Release to team**. Use the account menu to change availability and check the member list as the lead.
6. As admin, change a predicted category and team. Open **Analytics** to see the feedback in category confusions and team moves. Open **Evaluation** for strategy comparison, team routing, threshold sweeps, and latency. The benchmark can run ahead of the demo once the training tickets finish indexing.

Press **J** or **K** in the queue to focus a ticket, **Enter** to open it, **A** to accept suggestions, **M** to claim an eligible ticket, and **?** for keyboard help. Open **Keyboard shortcuts** in the header to turn off the single-key shortcuts. Ctrl/Cmd+K still opens the command palette. Accepting suggestions offers an undo for five seconds.

[Watch the short demo GIF](docs/triage-demo.gif)

![Ticket queue showing a live outage incident](docs/incident-queue.webp)

![Ticket detail showing similar-ticket evidence for a sign-in problem](docs/ticket-evidence.webp)

Chrome Lighthouse scored the ticket queue and ticket detail 100 for accessibility in both light and dark themes. The walkthrough also covered keyboard navigation, accept and undo, claim and release, reduced motion, and recovery guidance when the API is unreachable.

On 6 December 2026, `docker compose up --build -d` started a fresh checkout with empty PostgreSQL and RabbitMQ volumes, the cached CPU demo models, and alternate local ports. The worker indexed all 400 seed tickets. Admin sign-in, the public requester form, and the RabbitMQ queues passed the startup checks.

The v2 recheck covered field-level validation, role and team restrictions, queue filters, assignment, resolution, and duplicate feedback. RabbitMQ acknowledged two replayed messages without producing another prediction and sent an invalid diagnostic message through the triage dead-letter queue.

The 11 December 2026 Phase 5 check started from a clean project export, indexed all 410 seed and demo requests, and ran the 120-ticket kNN evaluation. It covered signed-in submission, the evidence strip, the outage drill, assignment and release, availability, and analytics feedback. Lighthouse accessibility scored 100 on the staff queue and ticket detail in both themes.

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

The API and worker share one Spring Boot image. The API serves HTTP and the worker consumes RabbitMQ jobs with its web server disabled. Nginx serves the React workspace and proxies `/api/` to Spring Boot. See the [build specification](ticket-triage-spec-v2.md), [customer portal addendum](ticket-triage-customer-portal-spec.md), and [working instructions](instructions.md).
