package com.example.triage.portal;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.OffsetDateTime;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
record PortalRequestView(long id, String title, String description, Impact impact, Status status,
                         List<TrackerStep> tracker, OffsetDateTime createdAt, OffsetDateTime updatedAt,
                         String handledBy, List<Action> allowedActions, List<Activity> timeline) {
    enum Impact { QUESTION, MINOR, BLOCKING, WIDESPREAD }
    enum Action { COMMENT, CANCEL }
    record Status(CustomerStatus code, String label) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record TrackerStep(CustomerStatus key, String label, String state, OffsetDateTime reachedAt, String tag) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Activity(String type, OffsetDateTime at, String label, Author author, String body) {}
    record Author(String name, String role) {}
    record Item(long id, String title, Status status, OffsetDateTime updatedAt, String latestActivity) {}
    record Page(List<Item> items, int page, int size, long totalElements, int totalPages) {}
    record Counts(long open, long waiting, long resolved, long all) {}
    record Receipt(long id) {}
}
