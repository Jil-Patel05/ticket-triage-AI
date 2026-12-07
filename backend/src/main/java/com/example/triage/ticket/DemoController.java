package com.example.triage.ticket;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.dataformat.csv.CsvMapper;
import com.fasterxml.jackson.dataformat.csv.CsvSchema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.io.IOException;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@PreAuthorize("hasRole('ADMIN')")
@Profile("api")
class DemoController {
    private final TicketService service;
    private final List<TicketInput> samples;

    DemoController(TicketService service) throws IOException {
        this.service = service;
        try (var stream = new ClassPathResource("data/demo_tickets.csv").getInputStream();
             var rows = new CsvMapper().readerFor(Sample.class).with(CsvSchema.emptySchema().withHeader())
                     .<Sample>readValues(stream)) {
            samples = rows.readAll().stream()
                    .map(sample -> new TicketInput(sample.title(), sample.description(), "Demo requester", "demo@acmecloud.test"))
                    .toList();
        }
    }

    @PostMapping("/api/admin/demo/send")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Sent send(@Valid @RequestBody Send input) {
        if (input.count() > samples.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose at most " + samples.size() + " sample tickets.");
        }
        return new Sent(service.submitBatch(samples.subList(0, input.count())));
    }

    record Send(@Min(1) int count) {}
    record Sent(List<Long> ticketIds) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Sample(String title, String description) {}
}
