package com.example.triage.announcement;

import com.example.triage.auth.SignedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("api")
class AnnouncementController {
    private static final String FIELDS = "id, message, severity, active, created_at, ended_at";
    private final JdbcClient jdbc;

    AnnouncementController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/public/announcements/active")
    List<Notice> active() {
        return jdbc.sql("""
                SELECT id, message, severity
                FROM announcements
                WHERE active AND ended_at IS NULL AND created_at <= now()
                ORDER BY CASE severity WHEN 'INCIDENT' THEN 0 WHEN 'WARNING' THEN 1 ELSE 2 END,
                         created_at DESC, id DESC
                """).query(Notice.class).list();
    }

    @GetMapping("/api/admin/announcements")
    List<ManagedNotice> list() {
        return jdbc.sql("SELECT " + FIELDS + " FROM announcements ORDER BY active DESC, created_at DESC, id DESC")
                .query(ManagedNotice.class).list();
    }

    @PostMapping("/api/admin/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    ManagedNotice create(@AuthenticationPrincipal SignedInUser admin, @Valid @RequestBody Edit edit) {
        return jdbc.sql("""
                INSERT INTO announcements (message, severity, active, created_by)
                VALUES (:message, :severity, :active, :admin) RETURNING
                """ + FIELDS).param("message", edit.message().strip()).param("severity", edit.severity().name())
                .param("active", edit.active()).param("admin", admin.id()).query(ManagedNotice.class).single();
    }

    @PutMapping("/api/admin/announcements/{id}")
    ManagedNotice edit(@PathVariable long id, @Valid @RequestBody Edit edit) {
        return jdbc.sql("""
                UPDATE announcements SET message = :message, severity = :severity, active = :active,
                    ended_at = CASE WHEN :active THEN NULL WHEN active THEN now() ELSE ended_at END
                WHERE id = :id RETURNING
                """ + FIELDS).param("message", edit.message().strip()).param("severity", edit.severity().name())
                .param("active", edit.active()).param("id", id).query(ManagedNotice.class).optional()
                .orElseThrow(AnnouncementController::missing);
    }

    @DeleteMapping("/api/admin/announcements/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        if (jdbc.sql("DELETE FROM announcements WHERE id = :id").param("id", id).update() == 0) throw missing();
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that service notice.");
    }

    record Notice(long id, String message, Severity severity) {}
    record ManagedNotice(long id, String message, Severity severity, boolean active,
                         OffsetDateTime createdAt, OffsetDateTime endedAt) {}
    record Edit(@NotBlank @Size(max = 300) String message, @NotNull Severity severity, @NotNull Boolean active) {}
    enum Severity { INFO, WARNING, INCIDENT }
}
