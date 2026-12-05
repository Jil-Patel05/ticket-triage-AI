package com.example.triage.evaluation;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("api")
class EvaluationController {
    private final EvaluationRunner evaluation;

    EvaluationController(EvaluationRunner evaluation) {
        this.evaluation = evaluation;
    }

    @PostMapping("/api/admin/evaluation/run")
    @ResponseStatus(HttpStatus.ACCEPTED)
    EvaluationRunner.Run start() {
        return evaluation.start();
    }

    @GetMapping("/api/admin/evaluation/latest")
    EvaluationRunner.Run latest() {
        return evaluation.latest();
    }
}
