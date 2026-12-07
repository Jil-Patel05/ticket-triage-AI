package com.example.triage.auth;

import com.example.triage.auth.SignedInUser.Role;

sealed interface AccountProfile {
    static AccountProfile of(SignedInUser user) {
        if (user.role() == Role.REQUESTER) {
            return new Requester(user.id(), user.email(), user.fullName(), user.role());
        }
        return new Staff(user.id(), user.email(), user.fullName(), user.role(),
                user.teamId(), user.teamName(), user.available());
    }

    record Requester(long id, String email, String fullName, Role role) implements AccountProfile {}

    record Staff(long id, String email, String fullName, Role role, Short teamId, String teamName,
                 boolean available) implements AccountProfile {}
}
