package com.example.triage.ticket;

import com.example.triage.attachment.Attachments.FileInfo;
import com.example.triage.similarity.TicketSearch.Resolution;
import com.example.triage.similarity.TicketSearch.Similar;
import com.example.triage.team.TeamDirectory.Assignee;
import com.example.triage.team.TeamDirectory.Category;
import com.example.triage.team.TeamDirectory.Team;
import java.time.Instant;
import java.util.List;

record TicketView(long id, String title, String description, String requesterName, String requesterEmail,
                  Long requesterId, boolean customerReplyPending,
                  Ticket.Status status, Category category, Ticket.Priority priority, boolean isUrgent,
                  Team team, Assignee assignee, String routingSource, String resolutionNotes,
                  String triageError, boolean isLabeled, Long duplicateOfId, String aiSummary, Double confidence,
                  Instant resolvedAt, Instant createdAt, Instant updatedAt) {
    record Page(List<TicketView> items, int page, int size, long totalElements, int totalPages) {}

    record Detail(TicketView ticket, Predictions.Prediction prediction, List<Similar> similar,
                  List<Resolution> suggestedResolutions, List<Predictions.Feedback> feedback, Requester requester,
                  List<FileInfo> attachments) {}
    record Requester(long id, String fullName, String email, long openRequests) {}
}
