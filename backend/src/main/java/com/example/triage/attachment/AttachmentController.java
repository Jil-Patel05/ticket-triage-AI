package com.example.triage.attachment;

import com.example.triage.auth.SignedInUser;
import com.example.triage.config.PeerRateLimit;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("api")
@PreAuthorize("isAuthenticated()")
@RequestMapping({"/api/portal/attachments", "/api/attachments"})
class AttachmentController {
    private final Attachments attachments;
    private final PeerRateLimit uploads = new PeerRateLimit(60);

    AttachmentController(Attachments attachments) {
        this.attachments = attachments;
    }

    @GetMapping("/limits")
    Attachments.Limits limits() { return attachments.limits(); }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    Attachments.FileInfo upload(@AuthenticationPrincipal SignedInUser user, @RequestPart MultipartFile file,
                                HttpServletRequest request) throws IOException {
        uploads.reserve(request.getRemoteAddr());
        return attachments.upload(user.id(), file);
    }

    @GetMapping("/{id}")
    ResponseEntity<Resource> download(@AuthenticationPrincipal SignedInUser user, @PathVariable long id) {
        var file = attachments.download(user, id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.contentType()))
                .contentLength(file.size()).cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(file.fileName(), StandardCharsets.UTF_8).build().toString())
                .body(file.resource());
    }
}
