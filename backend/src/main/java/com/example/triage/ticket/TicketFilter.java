package com.example.triage.ticket;

import com.example.triage.auth.SignedInUser;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

record TicketFilter(Ticket.Status status, Short categoryId, Ticket.Priority priority, Boolean urgent, Short teamId,
                    String assignee, @Size(max = 200) String q, @Min(0) @Max(1000000) Integer page,
                    @Min(1) @Max(100) Integer size, String sort, Long incidentId, Boolean customerReplied, Long requesterId) {
    private static final Set<String> SORT_FIELDS = Set.of("createdAt", "updatedAt", "title", "priority", "id");

    PageRequest paging() {
        String[] parts = (sort == null ? "createdAt,desc" : sort).split(",", -1);
        if (parts.length > 2 || !SORT_FIELDS.contains(parts[0])) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported sort field.");
        }
        var direction = parts.length == 1 ? Sort.Direction.ASC : Sort.Direction
                .fromOptionalString(parts[1]).orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "Sort direction must be asc or desc."));
        Sort order = Sort.by(direction, parts[0]);
        if (!"id".equals(parts[0])) order = order.and(Sort.by(direction, "id"));
        return PageRequest.of(page == null ? 0 : page, size == null ? 20 : size, order);
    }

    Specification<Ticket> specification(SignedInUser user, List<Long> incidentIds) {
        Long assigneeId = parseAssignee(user);
        String search = q == null ? "" : q.strip().toLowerCase(Locale.ROOT);
        return (root, query, builder) -> {
            var filters = new ArrayList<Predicate>();
            if (incidentIds != null) filters.add(incidentIds.isEmpty() ? builder.disjunction() : root.get("id").in(incidentIds));
            if (status != null) filters.add(builder.equal(root.get("status"), status));
            if (categoryId != null) filters.add(builder.equal(root.get("categoryId"), categoryId));
            if (priority != null) filters.add(builder.equal(root.get("priority"), priority));
            if (urgent != null) filters.add(builder.equal(root.get("isUrgent"), urgent));
            if (teamId != null) filters.add(builder.equal(root.get("teamId"), teamId));
            if (customerReplied != null) filters.add(builder.equal(root.get("customerReplyPending"), customerReplied));
            if (requesterId != null) filters.add(builder.equal(root.get("requesterId"), requesterId));
            if ("unassigned".equals(assignee)) filters.add(builder.isNull(root.get("assigneeId")));
            if (assigneeId != null) filters.add(builder.equal(root.get("assigneeId"), assigneeId));
            if (!search.isEmpty()) {
                String literal = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
                filters.add(builder.like(builder.lower(root.get("title")), "%" + literal + "%", '\\'));
            }
            return builder.and(filters.toArray(Predicate[]::new));
        };
    }

    private Long parseAssignee(SignedInUser user) {
        if (assignee == null || assignee.isBlank() || "unassigned".equals(assignee)) return null;
        if ("me".equals(assignee)) return user.id();
        try {
            long id = Long.parseLong(assignee);
            if (id > 0) return id;
        } catch (NumberFormatException ignored) {
            // Invalid ids share the same response as unsupported filter values.
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use me, unassigned, or a user id for assignee.");
    }
}
