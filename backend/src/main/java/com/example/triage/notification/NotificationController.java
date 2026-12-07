package com.example.triage.notification;

import com.example.triage.auth.SignedInUser;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("api")
@PreAuthorize("isAuthenticated()")
@RequestMapping({"/api/portal/notifications", "/api/notifications"})
class NotificationController {
    private final Notifications notifications;

    NotificationController(Notifications notifications) { this.notifications = notifications; }

    @GetMapping
    Notifications.Feed feed(@AuthenticationPrincipal SignedInUser user) {
        return notifications.feed(user.id());
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markRead(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        notifications.markRead(user.id(), id);
    }

    @PostMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markAllRead(@AuthenticationPrincipal SignedInUser user) {
        notifications.markAllRead(user.id());
    }
}
