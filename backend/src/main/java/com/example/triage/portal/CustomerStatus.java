package com.example.triage.portal;

enum CustomerStatus {
    RECEIVED("Received", 1), WITH_TEAM("With our team", 2), IN_PROGRESS("In progress", 3),
    WAITING_ON_YOU("Waiting for you", 3), RESOLVED("Resolved", 4), CLOSED("Closed", 4),
    CANCELLED("Cancelled", 0), LINKED("Same issue as another request", 3);

    final String label;
    final int step;

    CustomerStatus(String label, int step) {
        this.label = label;
        this.step = step;
    }

    PortalRequestView.Status view() {
        return new PortalRequestView.Status(this, label);
    }
}
