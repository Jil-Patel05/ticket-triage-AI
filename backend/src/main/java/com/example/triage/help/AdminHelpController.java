package com.example.triage.help;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("api")
@RequestMapping("/api/admin/help")
class AdminHelpController {
    private final HelpPublishing publishing;

    AdminHelpController(HelpPublishing publishing) {
        this.publishing = publishing;
    }

    @GetMapping("/articles")
    List<Article> list() { return publishing.list(); }

    @PostMapping("/articles")
    @ResponseStatus(HttpStatus.CREATED)
    Article create(@Valid @RequestBody Edit edit) { return publishing.save(null, edit); }

    @PutMapping("/articles/{id}")
    Article edit(@PathVariable long id, @Valid @RequestBody Edit edit) { return publishing.save(id, edit); }

    @DeleteMapping("/articles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) { publishing.delete(id); }

    @GetMapping("/deflection")
    Deflection deflection() { return new Deflection(publishing.deflectionCount()); }

    record Edit(@NotBlank @Size(max = 120) @Pattern(regexp = "[a-z0-9]+(?:-[a-z0-9]+)*") String slug,
                @NotBlank @Size(max = 200) String title, @NotBlank @Size(max = 300) String summary,
                @NotBlank @Size(max = 20000) String body, @NotNull HelpArticles.Topic topic,
                @NotNull Boolean published) {}
    record Article(long id, String slug, String title, String summary, String body, HelpArticles.Topic topic,
                   boolean published, OffsetDateTime updatedAt) {}
    record Deflection(long answeredWithArticle) {}
}
