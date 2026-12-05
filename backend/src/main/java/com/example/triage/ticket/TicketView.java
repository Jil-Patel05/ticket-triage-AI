package com.example.triage.ticket;

import com.example.triage.team.TeamDirectory.Assignee;
import com.example.triage.team.TeamDirectory.Category;
import com.example.triage.team.TeamDirectory.Team;
import java.time.Instant;
import java.util.List;

record TicketView(long id, String title, String description, String requesterName, String requesterEmail,
                  Ticket.Status status, Category category, Ticket.Priority priority, boolean isUrgent,
                  Team team, Assignee assignee, String routingSource, String resolutionNotes,
                  Instant resolvedAt, Instant createdAt, Instant updatedAt) {
    record Page(List<TicketView> items, int page, int size, long totalElements, int totalPages) {}

    record Detail(TicketView ticket, Object prediction, List<Object> similar,
                  List<Object> suggestedResolutions, List<Object> feedback) {}
}
