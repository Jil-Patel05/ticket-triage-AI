package com.example.triage.ticket;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "tickets")
class Ticket {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    String title;
    String description;
    String requesterName;
    String requesterEmail;
    Long requesterId;
    boolean customerReplyPending;
    @Enumerated(EnumType.STRING)
    Status status;
    Short categoryId;
    @Enumerated(EnumType.STRING)
    Priority priority;
    boolean isUrgent;
    Short teamId;
    Long assigneeId;
    String routingSource;
    String resolutionNotes;
    String triageError;
    int triageRun;
    boolean isLabeled;
    Long duplicateOfId;
    Instant resolvedAt;
    Instant createdAt;
    Instant updatedAt;

    protected Ticket() {}

    Ticket(TicketInput input) {
        status = Status.NEW;
        createdAt = Instant.now();
        apply(input);
    }

    void apply(TicketInput input) {
        title = input.title().strip();
        description = input.description().strip();
        requesterName = input.requesterName().strip();
        requesterEmail = input.requesterEmail().strip();
        updatedAt = Instant.now();
    }

    enum Status {
        NEW, TRIAGING, NEEDS_REVIEW, ROUTED, IN_PROGRESS, WAITING_ON_CUSTOMER,
        RESOLVED, CLOSED, CANCELLED, DUPLICATE, TRIAGE_FAILED
    }
    enum Priority { P1, P2, P3, P4 }
}
