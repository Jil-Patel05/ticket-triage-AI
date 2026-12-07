package com.example.triage.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("api")
@RequestMapping("/api")
class AuthController {
    private final AuthService auth;
    private final UserDirectory users;
    private final AuthRateLimit rateLimit;
    private final boolean demoSignIn;

    AuthController(AuthService auth, UserDirectory users, AuthRateLimit rateLimit,
                   @Value("${DEMO_SIGN_IN:true}") boolean demoSignIn,
                   @Value("${DEMO_PASSWORD:Passw0rd!}") String demoPassword) {
        this.auth = auth;
        this.users = users;
        this.rateLimit = rateLimit;
        this.demoSignIn = demoSignIn && "Passw0rd!".equals(demoPassword);
    }

    @PostMapping("/auth/login")
    AuthService.Session login(@Valid @RequestBody Login body, HttpServletRequest request) {
        rateLimit.login(request.getRemoteAddr());
        return auth.login(body.email(), body.password());
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    AuthService.Session register(@Valid @RequestBody Registration body, HttpServletRequest request) {
        rateLimit.register(request.getRemoteAddr());
        return auth.register(body.fullName(), body.email(), body.password());
    }

    @GetMapping("/auth/demo")
    DemoSignIn demoSignIn() {
        return new DemoSignIn(demoSignIn);
    }

    @GetMapping({"/me", "/auth/me"})
    AccountProfile me(@AuthenticationPrincipal SignedInUser user) {
        return AccountProfile.of(user);
    }

    @PatchMapping("/me")
    AccountProfile changeName(@AuthenticationPrincipal SignedInUser user, @Valid @RequestBody ProfileUpdate body) {
        return auth.changeName(user.id(), body.fullName());
    }

    @PostMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@AuthenticationPrincipal SignedInUser user, @Valid @RequestBody PasswordUpdate body) {
        auth.changePassword(user.id(), body.currentPassword(), body.newPassword());
    }

    @PatchMapping("/me/availability")
    @PreAuthorize("hasAnyRole('AGENT', 'TEAM_LEAD', 'ADMIN')")
    SignedInUser setAvailability(@AuthenticationPrincipal SignedInUser user, @Valid @RequestBody Availability input) {
        users.setAvailability(user.id(), input.isAvailable());
        return users.findById(user.id()).orElseThrow();
    }

    record Login(@NotBlank @Email @Size(max = 255) String email,
                 @NotBlank @Size(max = 72) String password) {}

    record Registration(@NotBlank @Size(max = 120) String fullName,
                        @NotBlank @Email @Size(max = 255) String email,
                        @NotBlank @Size(min = 10, max = 72) String password) {}
    record ProfileUpdate(@NotBlank @Size(max = 120) String fullName) {}
    record PasswordUpdate(@NotBlank @Size(max = 72) String currentPassword,
                          @NotBlank @Size(min = 10, max = 72) String newPassword) {}

    record DemoSignIn(boolean enabled) {}
    record Availability(@NotNull Boolean isAvailable) {}
}
