package com.example.triage.portal;

import com.example.triage.auth.SignedInUser;
import com.example.triage.portal.PortalRequestView.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("api")
@PreAuthorize("hasRole('REQUESTER')")
@RequestMapping("/api/portal/requests")
class PortalRequestController {
    private final PortalRequests requests;

    PortalRequestController(PortalRequests requests) {
        this.requests = requests;
    }

    @PostMapping
    ResponseEntity<Receipt> create(@AuthenticationPrincipal SignedInUser user,
                                   @RequestHeader(value = "Idempotency-Key", required = false) UUID submissionKey,
                                   @Valid @RequestBody Create input) {
        var receipt = requests.create(user, input.title(), input.description(), input.impact(), submissionKey, input.attachmentIds());
        return ResponseEntity.created(URI.create("/api/portal/requests/" + receipt.id())).body(receipt);
    }

    @GetMapping
    Page list(@AuthenticationPrincipal SignedInUser user, @RequestParam(defaultValue = "open") String tab,
              @RequestParam(defaultValue = "") @Size(max = 200) String q,
              @RequestParam(defaultValue = "0") @Min(0) @Max(1000000) int page,
              @RequestParam(defaultValue = "10") @Min(1) @Max(100) int size,
              @RequestParam(defaultValue = "updatedAt,desc") String sort) {
        PortalRequests.Tab selection;
        try {
            selection = PortalRequests.Tab.valueOf(tab.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose Open, Waiting for you, Resolved or All.");
        }
        if (!sort.equals("updatedAt,desc") && !sort.equals("updatedAt,asc")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported update order.");
        }
        return requests.list(user.id(), selection, q, sort.endsWith(",asc"), page, size);
    }

    @GetMapping("/summary")
    Counts counts(@AuthenticationPrincipal SignedInUser user) {
        return requests.counts(user.id());
    }

    @GetMapping("/{id}")
    PortalRequestView detail(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        return requests.detail(user.id(), id);
    }

    @PostMapping("/{id}/comments")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reply(@AuthenticationPrincipal SignedInUser user, @PathVariable long id, @Valid @RequestBody Reply input) {
        requests.reply(user.id(), id, input.body(), input.attachmentIds());
    }

    @PostMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void cancel(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        requests.cancel(user.id(), id);
    }

    @PostMapping("/{id}/confirm-resolved")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void confirm(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        requests.confirm(user.id(), id);
    }

    @PostMapping("/{id}/reopen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reopen(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        requests.reopen(user.id(), id);
    }

    @PostMapping("/{id}/rating")
    @ResponseStatus(HttpStatus.CREATED)
    void rate(@AuthenticationPrincipal SignedInUser user, @PathVariable long id, @Valid @RequestBody Vote vote) {
        requests.rate(user.id(), id, vote.rating(), vote.comment());
    }

    record Create(@NotBlank(message = "Add a short summary so we can find your request.") @Size(max = 200) String title,
                  @NotBlank(message = "Describe what happened.") @Size(max = 5000) String description, Impact impact,
                  @Size(max = 100) List<Long> attachmentIds) {}
    record Reply(@NotBlank(message = "Enter a reply before sending.") @Size(max = 5000) String body,
                 @Size(max = 100) List<Long> attachmentIds) {}
    record Vote(@NotNull @Min(1) @Max(5) Integer rating, @Size(max = 500) String comment) {}
}
