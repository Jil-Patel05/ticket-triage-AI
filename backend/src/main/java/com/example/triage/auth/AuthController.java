package com.example.triage.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("api")
@RequestMapping("/api")
class AuthController {
    private final AuthService auth;
    private final UserDirectory users;
    private final boolean demoSignIn;

    AuthController(AuthService auth, UserDirectory users, @Value("${DEMO_SIGN_IN:true}") boolean demoSignIn,
                   @Value("${DEMO_PASSWORD:Passw0rd!}") String demoPassword) {
        this.auth = auth;
        this.users = users;
        this.demoSignIn = demoSignIn && "Passw0rd!".equals(demoPassword);
    }

    @PostMapping("/auth/login")
    AuthService.Session login(@Valid @RequestBody Login body) {
        return auth.login(body.email(), body.password());
    }

    @GetMapping("/auth/demo")
    DemoSignIn demoSignIn() {
        return new DemoSignIn(demoSignIn);
    }

    @GetMapping("/auth/me")
    SignedInUser me(@AuthenticationPrincipal SignedInUser user) {
        return user;
    }

    @PatchMapping("/me/availability")
    SignedInUser setAvailability(@AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Availability input) {
        users.setAvailability(user.id(), input.isAvailable());
        return users.findById(user.id()).orElseThrow();
    }

    record Login(@NotBlank @Email @Size(max = 255) String email,
                 @NotBlank @Size(max = 72) String password) {}

    record DemoSignIn(boolean enabled) {}
    record Availability(@NotNull Boolean isAvailable) {}
}
