# Ticket triage working instructions

- Read [ticket-triage-spec-v2.md](ticket-triage-spec-v2.md) and use [ticket-triage-customer-portal-spec.md](ticket-triage-customer-portal-spec.md) for portal phases.
- Build one phase at a time. Run `docker compose up --build`, verify the current phase, and update the README. Leave changes unstaged and uncommitted. The project owner handles Git commits. Wait for the next instruction before starting another phase.
- Keep the personal project simple. Prefer readable code and existing components. Use short comments for important or non-obvious logic.
- Keep the Spring Boot and Spring AI backend in `backend/` and the frontend in `frontend/`. Run the application stack through Docker Compose.
- Do not generate automated test case files. Check behavior with Docker, API requests, and browser smoke checks. The CSV datasets requested by the spec are application data.
- Keep the UI consistent with the design system. Check layout, accessibility, and loading, empty, and error states as each screen is added.
