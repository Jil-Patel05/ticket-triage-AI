package com.example.triage.team;

import com.example.triage.auth.SignedInUser;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
@Profile("api")
@RequestMapping("/api")
@SecurityRequirement(name = "bearerAuth")
class TeamController {
    private final TeamDirectory directory;

    TeamController(TeamDirectory directory) {
        this.directory = directory;
    }

    @GetMapping("/teams")
    List<TeamDirectory.Team> teams() {
        return directory.teams();
    }

    @GetMapping("/categories")
    List<TeamDirectory.Category> categories() {
        return directory.categories();
    }

    @GetMapping("/teams/{id}/members")
    List<TeamDirectory.Member> members(@PathVariable short id) {
        return directory.members(id);
    }

    @PutMapping("/admin/categories/{id}/team")
    @PreAuthorize("hasRole('ADMIN')")
    TeamDirectory.Category changeMapping(@PathVariable short id, @Valid @RequestBody TeamMapping mapping,
                                         @AuthenticationPrincipal SignedInUser user) {
        return directory.changeMapping(id, mapping.teamId(), user);
    }

    record TeamMapping(@NotNull @Positive Short teamId) {}
}
