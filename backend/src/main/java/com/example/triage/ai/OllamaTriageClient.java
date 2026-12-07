package com.example.triage.ai;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.ollama.api.OllamaChatOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

@Component
class OllamaTriageClient implements TriageLlmClient {
    public static final List<String> CATEGORIES = List.of("LOGIN_AUTH", "BILLING", "BUG", "OUTAGE_PERFORMANCE",
            "ACCOUNT_MANAGEMENT", "FEATURE_REQUEST", "INTEGRATION_API", "GENERAL_QUESTION");
    private static final List<String> PRIORITIES = List.of("P1", "P2", "P3", "P4");
    private static final List<String> SENTIMENTS = List.of("NEGATIVE", "NEUTRAL", "POSITIVE");
    private static final Map<String, Object> SCHEMA = Map.of("type", "object", "additionalProperties", false,
            "required", List.of("category", "priority", "is_urgent", "urgency_reasons", "sentiment", "summary"),
            "properties", Map.of(
                    "category", Map.of("type", "string", "enum", CATEGORIES),
                    "priority", Map.of("type", "string", "enum", PRIORITIES),
                    "is_urgent", Map.of("type", "boolean"),
                    "urgency_reasons", Map.of("type", "array", "maxItems", 3, "items", Map.of("type", "string")),
                    "sentiment", Map.of("type", "string", "enum", SENTIMENTS),
                    "summary", Map.of("type", "string")));

    private final ChatClient chat;
    private final ObjectMapper json;
    private final String prompt;
    private final String model;
    private final OllamaChatOptions options;

    OllamaTriageClient(ChatClient.Builder builder, ObjectMapper json,
                       @Value("${spring.ai.ollama.chat.options.model}") String model) throws IOException {
        this.chat = builder.build();
        this.json = json;
        this.prompt = new ClassPathResource("prompts/triage-system.txt").getContentAsString(StandardCharsets.UTF_8);
        this.model = model;
        this.options = OllamaChatOptions.builder().format(SCHEMA).numCtx(2048).numPredict(160).useMMap(true)
                .keepAlive("20m").temperature(0.0).build();
    }

    @Override
    public String modelName() {
        return model;
    }

    @Override
    public Result classify(String title, String description, String impact) {
        try {
            String ticket = json.writeValueAsString(Map.of("title", title, "description", description));
            String data = "Ticket data: " + ticket + (impact == null ? "" :
                    "\nThe customer says the impact is: " + impact + " (unverified hint).");
            String output = chat.prompt().system(prompt)
                    .user(user -> user.text("{ticket}").param("ticket", data))
                    .options(options).call().content();
            var result = (Result) json.readerFor(Result.class).with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                    DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readValue(output);
            if (!valid(result)) throw new IllegalStateException("Invalid triage model response");
            return result;
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Invalid triage model response");
        }
    }

    private boolean valid(Result result) {
        return result != null && result.category() != null && CATEGORIES.contains(result.category())
                && result.priority() != null && PRIORITIES.contains(result.priority())
                && result.sentiment() != null && SENTIMENTS.contains(result.sentiment())
                && result.urgent() != null && result.summary() != null && !result.summary().isBlank()
                && result.summary().length() <= 240 && result.reasons() != null && result.reasons().size() <= 3
                && result.reasons().stream().allMatch(reason -> reason != null && !reason.isBlank() && reason.length() <= 120);
    }
}
