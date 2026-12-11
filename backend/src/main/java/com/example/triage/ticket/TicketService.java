package com.example.triage.ticket;

import com.example.triage.attachment.Attachments;
import com.example.triage.auth.SignedInUser;
import com.example.triage.messaging.TriageRequested;
import com.example.triage.similarity.EmbeddingIndex;
import com.example.triage.similarity.TicketSearch;
import com.example.triage.team.TeamDirectory;
import com.example.triage.team.TeamDirectory.Assignee;
import com.example.triage.team.TeamDirectory.Category;
import com.example.triage.team.TeamDirectory.Team;
import com.example.triage.triage.Incidents;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
@Transactional(readOnly = true)
class TicketService {
    private final TicketRepository tickets;
    private final TeamDirectory directory;
    private final EmbeddingIndex index;
    private final TicketSearch search;
    private final ApplicationEventPublisher events;
    private final Predictions predictions;
    private final Incidents incidents;
    private final JdbcClient jdbc;
    private final Attachments attachments;

    TicketService(TicketRepository tickets, TeamDirectory directory, EmbeddingIndex index,
                  TicketSearch search, ApplicationEventPublisher events, Predictions predictions, Incidents incidents,
                  JdbcClient jdbc, Attachments attachments) {
        this.tickets = tickets;
        this.directory = directory;
        this.index = index;
        this.search = search;
        this.events = events;
        this.predictions = predictions;
        this.incidents = incidents;
        this.jdbc = jdbc;
        this.attachments = attachments;
    }

    @Transactional
    TicketView create(TicketInput input) {
        return views(List.of(createTicket(input))).getFirst();
    }

    @Transactional
    List<Long> submitBatch(List<TicketInput> inputs) {
        return inputs.stream().map(this::createTicket).map(ticket -> ticket.id).toList();
    }

    TicketView.Page list(TicketFilter filter, SignedInUser user) {
        var incidentIds = filter.incidentId() == null ? null : incidents.ticketIds(filter.incidentId());
        var page = tickets.findAll(filter.specification(user, incidentIds), filter.paging());
        return new TicketView.Page(views(page.getContent()), page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }

    TicketView.Detail detail(long id) {
        var ticket = tickets.findById(id).orElseThrow(TicketService::notFound);
        var prediction = ticket.status == Ticket.Status.NEW || ticket.status == Ticket.Status.TRIAGING
                ? null : predictions.latest(id).orElse(null);
        return new TicketView.Detail(views(List.of(ticket)).getFirst(), prediction,
                search.similar(id), search.resolutions(id), predictions.feedback(id), requester(ticket.requesterId),
                attachments.staffFiles(id).stream().filter(file -> file.commentId() == null)
                        .map(Attachments.LinkedFile::info).toList());
    }

    @Transactional
    TicketView update(long id, TicketInput input) {
        index.lockForWrite();
        var ticket = editable(id);
        boolean textChanged = !ticket.title.equals(input.title().strip()) ||
                !ticket.description.equals(input.description().strip());
        ticket.apply(input);
        if (textChanged) {
            index.invalidate(id);
            events.publishEvent(new TriageRequested(id, ++ticket.triageRun));
        }
        return views(List.of(ticket)).getFirst();
    }

    @Transactional
    void delete(long id, SignedInUser user) {
        if (user.role() != SignedInUser.Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can delete tickets.");
        }
        index.lockForWrite();
        var ticket = editable(id);
        index.invalidate(id);
        tickets.delete(ticket);
    }

    private Ticket createTicket(TicketInput input) {
        var ticket = tickets.save(new Ticket(input));
        events.publishEvent(new TriageRequested(ticket.id, ticket.triageRun));
        return ticket;
    }

    private Ticket editable(long id) {
        var ticket = tickets.findForUpdate(id).orElseThrow(TicketService::notFound);
        if (ticket.status != Ticket.Status.NEW) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only new tickets can be edited or deleted.");
        }
        if (ticket.requesterId != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Requests submitted through the portal cannot be edited or deleted.");
        }
        return ticket;
    }

    private TicketView.Requester requester(Long id) {
        if (id == null) return null;
        return jdbc.sql("""
                SELECT u.id, u.full_name, u.email,
                    (SELECT count(*) FROM tickets t WHERE t.requester_id = u.id
                        AND t.status NOT IN ('RESOLVED', 'CLOSED', 'CANCELLED')) AS open_requests
                FROM users u WHERE u.id = :id
                """).param("id", id).query(TicketView.Requester.class).optional().orElse(null);
    }

    private List<TicketView> views(List<Ticket> rows) {
        if (rows.isEmpty()) return List.of();

        Map<Short, Team> teams = directory.teams().stream()
                .collect(Collectors.toMap(Team::id, Function.identity()));
        Map<Short, Category> categories = directory.categories().stream()
                .collect(Collectors.toMap(Category::id, Function.identity()));
        var ids = rows.stream().map(ticket -> ticket.assigneeId).filter(Objects::nonNull).distinct().toList();
        Map<Long, Assignee> assignees = directory.assignees(ids).stream()
                .collect(Collectors.toMap(Assignee::id, Function.identity()));
        var summaries = predictions.summaries(rows.stream().map(ticket -> ticket.id).toList());

        return rows.stream().map(ticket -> {
            var summary = summaries.get(ticket.id);
            return new TicketView(ticket.id, ticket.title, ticket.description,
                ticket.requesterName, ticket.requesterEmail, ticket.requesterId, ticket.customerReplyPending,
                ticket.status, categories.get(ticket.categoryId),
                ticket.priority, ticket.isUrgent, teams.get(ticket.teamId), assignees.get(ticket.assigneeId),
                ticket.routingSource, ticket.resolutionNotes, ticket.triageError, ticket.isLabeled, ticket.duplicateOfId,
                summary == null ? null : summary.summary(), summary == null ? null : summary.confidence(),
                ticket.resolvedAt, ticket.createdAt, ticket.updatedAt);
        }).toList();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "This ticket could not be found.");
    }
}
