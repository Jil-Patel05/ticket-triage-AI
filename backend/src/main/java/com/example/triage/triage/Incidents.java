package com.example.triage.triage;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@Service
public class Incidents {
    private final JdbcClient jdbc;
    private final int window;
    private final int minimum;
    private final double threshold;

    Incidents(JdbcClient jdbc, @Value("${triage.incident-window-min}") int window,
              @Value("${triage.incident-min-tickets}") int minimum, @Value("${triage.similar-threshold}") double threshold) {
        this.jdbc = jdbc;
        this.window = window;
        this.minimum = minimum;
        this.threshold = threshold;
    }

    public boolean detected(long ticketId) {
        return ticketIds(ticketId).size() >= minimum;
    }

    public List<Long> ticketIds(long ticketId) {
        return jdbc.sql("""
                SELECT t.id FROM ticket_embeddings origin
                JOIN ticket_embeddings e ON e.model=origin.model
                JOIN tickets t ON t.id=e.ticket_id
                WHERE origin.ticket_id=:id AND t.source='USER'
                  AND t.created_at >= now() - (:window * interval '1 minute')
                  AND (t.id=:id OR 1 - (origin.embedding <=> e.embedding) >= :threshold)
                ORDER BY t.created_at DESC, t.id DESC
                """).param("id", ticketId).param("window", window).param("threshold", threshold).query(Long.class).list();
    }

    List<Incident> active() {
        return jdbc.sql("""
                SELECT DISTINCT ON (p.ticket_id) p.ticket_id
                FROM ai_predictions p JOIN tickets t ON t.id=p.ticket_id
                WHERE p.possible_incident AND t.created_at >= now() - (:window * interval '1 minute')
                ORDER BY p.ticket_id DESC, p.id DESC LIMIT 10
                """).param("window", window).query(Long.class).list().stream()
                .map(id -> new Incident(id, ticketIds(id), window))
                .filter(incident -> incident.ticketIds().size() >= minimum).limit(1).toList();
    }

    public record Incident(long anchorId, List<Long> ticketIds, int windowMinutes) {}
}

@RestController
@PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
@Profile("api")
@SecurityRequirement(name = "bearerAuth")
class IncidentController {
    private final Incidents incidents;
    IncidentController(Incidents incidents) { this.incidents = incidents; }

    @GetMapping("/api/incidents/active")
    List<Incidents.Incident> active() { return incidents.active(); }
}
