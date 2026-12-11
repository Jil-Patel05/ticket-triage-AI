package com.example.triage.portal;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Profile("api")
class AutoCloseRequests {
    private final JdbcClient jdbc;
    private final BigDecimal seconds;

    AutoCloseRequests(JdbcClient jdbc, @Value("${AUTO_CLOSE_DAYS:7}") BigDecimal days) {
        if (days.signum() < 0 || days.compareTo(BigDecimal.valueOf(3650)) > 0) {
            throw new IllegalArgumentException("AUTO_CLOSE_DAYS must be between 0 and 3650.");
        }
        this.jdbc = jdbc;
        this.seconds = days.multiply(BigDecimal.valueOf(86400));
    }

    @Scheduled(fixedDelayString = "${AUTO_CLOSE_INTERVAL_MS:60000}", initialDelayString = "${AUTO_CLOSE_INTERVAL_MS:60000}")
    void closeDueRequests() {
        jdbc.sql("""
                WITH due AS (
                    SELECT id FROM tickets WHERE requester_id IS NOT NULL AND status = 'RESOLVED'
                        AND resolved_at <= statement_timestamp() - :seconds * interval '1 second'
                    ORDER BY resolved_at, id LIMIT 100 FOR UPDATE SKIP LOCKED
                )
                UPDATE tickets t SET status = 'CLOSED', closed_at = now(), updated_at = now()
                FROM due WHERE t.id = due.id
                """).param("seconds", seconds).update();
    }
}
