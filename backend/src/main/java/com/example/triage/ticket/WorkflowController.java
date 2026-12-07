package com.example.triage.ticket;

import com.example.triage.auth.SignedInUser;
import com.example.triage.comment.ConversationStore;
import com.example.triage.comment.ConversationStore.Visibility;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
@Profile("api")
@RequestMapping("/api/tickets/{id}")
@SecurityRequirement(name = "bearerAuth")
@ResponseStatus(HttpStatus.NO_CONTENT)
class WorkflowController {
    private final TicketWorkflow workflow;
    WorkflowController(TicketWorkflow workflow) { this.workflow = workflow; }

    @PostMapping("/triage")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void retry(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) { workflow.retry(id, user); }

    @PostMapping("/accept")
    void accept(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @RequestBody(required = false) Accept input) {
        workflow.accept(id, user, input != null && input.assignToMe());
    }

    @PostMapping("/accept/undo")
    void undoAccept(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) { workflow.undoAccept(id, user); }

    @PostMapping("/override")
    void override(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Changes input) {
        workflow.override(id, user, input.categoryId(), input.priority().name(), input.isUrgent(), input.teamId());
    }

    @PostMapping("/claim")
    void claim(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) { workflow.claim(id, user); }

    @PostMapping("/assign")
    void assign(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Assignment input) {
        workflow.assign(id, user, input.assigneeId());
    }

    @PostMapping("/release")
    void release(@PathVariable long id, @AuthenticationPrincipal SignedInUser user) { workflow.release(id, user); }

    @PostMapping("/resolve")
    void resolve(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Resolution input) {
        workflow.resolve(id, user, input.customerMessage(), input.resolutionNotes(), input.attachmentIds());
    }

    @GetMapping("/conversation")
    @ResponseStatus(HttpStatus.OK)
    List<ConversationStore.StaffEntry> conversation(@PathVariable long id) {
        return workflow.timeline(id);
    }

    @PostMapping("/comments")
    void comment(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Comment input) {
        workflow.addComment(id, user, input.body(), input.visibility(), input.waitForCustomer(), input.attachmentIds());
    }

    @PostMapping("/duplicate")
    void duplicate(@PathVariable long id, @AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Duplicate input) {
        workflow.duplicate(id, user, input.duplicateOfId());
    }

    @PostMapping("/similar/{otherId}/dismiss")
    void dismiss(@PathVariable long id, @PathVariable long otherId, @AuthenticationPrincipal SignedInUser user) {
        workflow.dismiss(id, user, otherId);
    }

    record Accept(boolean assignToMe) {}
    record Changes(@NotNull @Positive Short categoryId, @NotNull Ticket.Priority priority, boolean isUrgent, @Positive Short teamId) {}
    record Assignment(@NotNull @Positive Long assigneeId) {}
    record Resolution(@NotBlank(message = "Enter a message to the customer.") @Size(max=5000) String customerMessage,
                      @Size(max=5000) String resolutionNotes, @Size(max=100) List<Long> attachmentIds) {}
    record Comment(@NotBlank @Size(max=5000) String body, @NotNull Visibility visibility, boolean waitForCustomer,
                   @Size(max=100) List<Long> attachmentIds) {}
    record Duplicate(@NotNull @Positive Long duplicateOfId) {}
}
