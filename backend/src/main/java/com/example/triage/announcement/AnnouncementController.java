package com.example.triage.announcement;

import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("api")
class AnnouncementController {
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

    record Notice(long id, String message, Severity severity) {}
    enum Severity { INFO, WARNING, INCIDENT }
}
