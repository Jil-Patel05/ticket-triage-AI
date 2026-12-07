package com.example.triage.ticket;

import com.example.triage.auth.SignedInUser;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import java.net.URI;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
@Profile("api")
@RequestMapping("/api/tickets")
@SecurityRequirement(name = "bearerAuth")
class TicketController {
    private final TicketService tickets;

    TicketController(TicketService tickets) {
        this.tickets = tickets;
    }

    @GetMapping
    TicketView.Page list(@Valid @ParameterObject TicketFilter filter, @AuthenticationPrincipal SignedInUser user) {
        return tickets.list(filter, user);
    }

    @PostMapping
    ResponseEntity<TicketView> create(@Valid @RequestBody TicketInput input) {
        var ticket = tickets.create(input);
        return ResponseEntity.created(URI.create("/api/tickets/" + ticket.id())).body(ticket);
    }

    @GetMapping("/{id}")
    TicketView.Detail detail(@PathVariable long id) {
        return tickets.detail(id);
    }

    @PutMapping("/{id}")
    TicketView update(@PathVariable long id, @Valid @RequestBody TicketInput input) {
        return tickets.update(id, input);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) {
        tickets.delete(id, user);
    }
}
