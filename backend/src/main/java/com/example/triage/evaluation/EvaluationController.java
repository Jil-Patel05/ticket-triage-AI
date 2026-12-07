package com.example.triage.evaluation;

import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasRole('ADMIN')")
@Profile("api")
class EvaluationController {
    private final EvaluationRunner evaluation;

    EvaluationController(EvaluationRunner evaluation) {
        this.evaluation = evaluation;
    }

    @PostMapping("/api/admin/evaluation/run")
    @ResponseStatus(HttpStatus.ACCEPTED)
    EvaluationRunner.Run start(@RequestBody(required = false) Options options) {
        return evaluation.start(options == null || !Boolean.FALSE.equals(options.includeLlm()));
    }

    @GetMapping("/api/admin/evaluation/latest")
    EvaluationRunner.Run latest() {
        return evaluation.latest();
    }

    record Options(Boolean includeLlm) {}
}
