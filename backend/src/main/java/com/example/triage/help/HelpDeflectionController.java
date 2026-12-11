package com.example.triage.help;

import com.example.triage.auth.SignedInUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("api")
class HelpDeflectionController {
    private final JdbcClient jdbc;

    HelpDeflectionController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @PostMapping("/api/portal/help/answered")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void answered(@AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Answer answer) {
        boolean recorded = jdbc.sql("""
                WITH inserted AS (
                    INSERT INTO help_deflections (requester_id, draft_id, article_id)
                    SELECT :requester, :draft, id FROM help_articles WHERE slug = :slug AND published
                    ON CONFLICT (requester_id, draft_id) DO UPDATE SET draft_id = excluded.draft_id RETURNING 1
                )
                SELECT EXISTS (SELECT 1 FROM inserted) OR EXISTS (
                    SELECT 1 FROM help_deflections WHERE requester_id = :requester AND draft_id = :draft
                )
                """).param("requester", user.id()).param("draft", answer.draftId()).param("slug", answer.slug())
                .query(Boolean.class).single();
        if (!recorded) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "This article is no longer available.");
    }

    record Answer(@NotBlank @Size(max = 120) String slug, @NotNull UUID draftId) {}
}
