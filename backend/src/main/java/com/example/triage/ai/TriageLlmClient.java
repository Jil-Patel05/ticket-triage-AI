package com.example.triage.ai;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public interface TriageLlmClient {
    String modelName();
    Result classify(String title, String description, String impact);

    record Result(String category, String priority, @JsonProperty("is_urgent") Boolean urgent,
                  @JsonProperty("urgency_reasons") List<String> reasons, String sentiment, String summary) {}
}
