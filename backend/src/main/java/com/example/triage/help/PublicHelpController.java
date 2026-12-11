package com.example.triage.help;

import com.example.triage.config.PeerRateLimit;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("api")
@RequestMapping("/api/public/help")
class PublicHelpController {
    private final HelpArticles articles;
    private final PeerRateLimit searches = new PeerRateLimit(180);
    private final PeerRateLimit feedback = new PeerRateLimit(60);

    PublicHelpController(HelpArticles articles) {
        this.articles = articles;
    }

    @GetMapping("/articles")
    List<HelpArticles.Summary> list(@RequestParam(defaultValue = "") @Size(max = 200) String q,
                                    @RequestParam(required = false) HelpArticles.Topic topic,
                                    @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit,
                                    HttpServletRequest request) {
        if (!q.isBlank()) searches.reserve(request.getRemoteAddr());
        return articles.list(q.strip(), topic, limit);
    }

    @GetMapping("/search")
    List<HelpArticles.Summary> search(@RequestParam @Size(max = 200) String q,
                                     @RequestParam(required = false) HelpArticles.Topic topic,
                                     @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit,
                                     HttpServletRequest request) {
        searches.reserve(request.getRemoteAddr());
        return articles.search(q.strip(), topic, limit);
    }

    @GetMapping("/suggest")
    List<HelpArticles.Suggestion> suggest(@RequestParam @Size(max = 200) String q, HttpServletRequest request) {
        searches.reserve(request.getRemoteAddr());
        String query = q.strip();
        return query.length() < 6 ? List.of() : articles.suggest(query);
    }

    @GetMapping("/articles/{slug}")
    HelpArticles.Article article(@PathVariable @Size(max = 120) String slug) {
        return articles.find(slug).orElseThrow(PublicHelpController::notFound);
    }

    @PostMapping("/articles/{slug}/feedback")
    HelpArticles.FeedbackCounts feedback(@PathVariable @Size(max = 120) String slug,
                                         @Valid @RequestBody Feedback input, HttpServletRequest request) {
        feedback.reserve(request.getRemoteAddr());
        return articles.recordFeedback(slug, input.helpful()).orElseThrow(PublicHelpController::notFound);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that help article.");
    }

    record Feedback(@NotNull Boolean helpful) {}
}
