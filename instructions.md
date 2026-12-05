# Ticket triage working instructions

- Read [ticket-triage-spec-v2.md](ticket-triage-spec-v2.md) before starting a phase. Use its scope, design system, and acceptance checks.
- Build one phase at a time in the order in the spec. Run `docker compose up --build`, verify the current phase, update the README, and commit. Wait for the next instruction before starting another phase.
- Keep the personal project simple. Prefer readable code and existing components. Use short comments for important or non-obvious logic.
- Keep the Spring Boot and Spring AI backend in `backend/` and the frontend in `frontend/`. Run the application stack through Docker Compose.
- Do not generate automated test case files. Check behavior with Docker, API requests, and browser smoke checks. The CSV datasets requested by the spec are application data.
- Keep the UI consistent with the design system. Check layout, accessibility, and loading, empty, and error states as each screen is added.
