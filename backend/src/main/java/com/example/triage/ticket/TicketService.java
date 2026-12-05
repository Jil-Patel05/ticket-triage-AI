package com.example.triage.ticket;

import com.example.triage.auth.SignedInUser;
import com.example.triage.team.TeamDirectory;
import com.example.triage.team.TeamDirectory.Assignee;
import com.example.triage.team.TeamDirectory.Category;
import com.example.triage.team.TeamDirectory.Team;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
@Transactional(readOnly = true)
class TicketService {
    private final TicketRepository tickets;
    private final TeamDirectory directory;

    TicketService(TicketRepository tickets, TeamDirectory directory) {
        this.tickets = tickets;
        this.directory = directory;
    }

    @Transactional
    long submit(TicketInput input) {
        return tickets.save(new Ticket(input)).id;
    }

    @Transactional
    TicketView create(TicketInput input) {
        return views(List.of(tickets.save(new Ticket(input)))).getFirst();
    }

    TicketView.Page list(TicketFilter filter, SignedInUser user) {
        var page = tickets.findAll(filter.specification(user), filter.paging());
        return new TicketView.Page(views(page.getContent()), page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }

    TicketView.Detail detail(long id) {
        var ticket = tickets.findById(id).orElseThrow(TicketService::notFound);
        return new TicketView.Detail(views(List.of(ticket)).getFirst(), null, List.of(), List.of(), List.of());
    }

    @Transactional
    TicketView update(long id, TicketInput input) {
        var ticket = editable(id);
        ticket.apply(input);
        return views(List.of(ticket)).getFirst();
    }

    @Transactional
    void delete(long id, SignedInUser user) {
        if (user.role() != SignedInUser.Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can delete tickets.");
        }
        tickets.delete(editable(id));
    }

    private Ticket editable(long id) {
        var ticket = tickets.findForUpdate(id).orElseThrow(TicketService::notFound);
        if (ticket.status != Ticket.Status.NEW) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only new tickets can be edited or deleted.");
        }
        return ticket;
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

        return rows.stream().map(ticket -> new TicketView(ticket.id, ticket.title, ticket.description,
                ticket.requesterName, ticket.requesterEmail, ticket.status, categories.get(ticket.categoryId),
                ticket.priority, ticket.isUrgent, teams.get(ticket.teamId), assignees.get(ticket.assigneeId),
                ticket.routingSource, ticket.resolutionNotes, ticket.resolvedAt, ticket.createdAt, ticket.updatedAt)).toList();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "This ticket could not be found.");
    }
}
