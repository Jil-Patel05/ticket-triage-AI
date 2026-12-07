package com.example.triage.similarity;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
@Profile("api")
@RequestMapping("/api/search")
@SecurityRequirement(name = "bearerAuth")
class SearchController {
    private final TicketSearch search;

    SearchController(TicketSearch search) {
        this.search = search;
    }

    @GetMapping("/semantic")
    List<TicketSearch.Result> semantic(@RequestParam @NotBlank @Size(max = 200) String q,
                                       @RequestParam(defaultValue = "10") @Min(1) @Max(50) int limit) {
        return search.semantic(q, limit);
    }

    @GetMapping("/keyword")
    List<TicketSearch.Result> keyword(@RequestParam @NotBlank @Size(max = 200) String q,
                                      @RequestParam(defaultValue = "10") @Min(1) @Max(50) int limit) {
        return search.keyword(q, limit);
    }

    @GetMapping("/index-progress")
    TicketSearch.Progress progress() {
        return search.progress();
    }
}
