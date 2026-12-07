package com.example.triage.auth;

public record SignedInUser(long id, String email, String fullName, Role role, Short teamId, String teamName,
                           boolean available) {
    public enum Role { ADMIN, TEAM_LEAD, AGENT, REQUESTER }
}
