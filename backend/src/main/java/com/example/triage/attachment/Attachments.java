package com.example.triage.attachment;

import com.example.triage.auth.SignedInUser;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.sql.Types;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@Profile("api")
public class Attachments {
    private static final Logger log = LoggerFactory.getLogger(Attachments.class);
    private static final long MB = 1024L * 1024;
    private static final String FILES = "SELECT a.id, a.file_name, a.size_bytes AS size, a.content_type, a.comment_id FROM attachments a ";
    private final Path directory;
    private final Limits limits;
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final TransactionTemplate transactions;

    Attachments(JdbcClient jdbc, ObjectMapper json, TransactionTemplate transactions,
                @Value("${UPLOAD_DIR:./uploads}") String directory,
                @Value("${MAX_FILE_MB:5}") int maxMb, @Value("${MAX_FILES_PER_MESSAGE:5}") int maxFiles) {
        if (maxMb < 1 || maxMb > 25 || maxFiles < 1 || maxFiles > 100) {
            throw new IllegalArgumentException("MAX_FILE_MB must be 1–25 and MAX_FILES_PER_MESSAGE must be 1–100.");
        }
        this.directory = Path.of(directory).toAbsolutePath().normalize();
        this.limits = new Limits(maxMb, maxFiles);
        this.jdbc = jdbc;
        this.json = json;
        this.transactions = transactions;
    }

    Limits limits() { return limits; }

    FileInfo upload(long uploader, MultipartFile file) throws IOException {
        if (file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a file that contains data.");
        if (file.getSize() > limits.maxFileMb() * MB) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Files can be up to " + limits.maxFileMb() + " MB.");
        }
        String name = cleanName(file.getOriginalFilename());
        byte[] bytes = file.getBytes();
        String type = AttachmentType.validate(name, bytes, json);
        String storageName = UUID.randomUUID().toString();
        Files.createDirectories(directory);
        Path target = directory.resolve(storageName);
        boolean created = false;
        try {
            try (var output = Files.newOutputStream(target, StandardOpenOption.CREATE_NEW)) {
                created = true;
                output.write(bytes);
            }
            long id = transactions.execute(status -> jdbc.sql("""
                    INSERT INTO attachments (uploader_id, file_name, storage_name, content_type, size_bytes)
                    VALUES (:uploader, :name, :storage, :type, :size) RETURNING id
                    """).param("uploader", uploader).param("name", name).param("storage", storageName)
                    .param("type", type).param("size", bytes.length).query(Long.class).single());
            return new FileInfo(id, name, bytes.length, type);
        } catch (IOException | RuntimeException failure) {
            if (created) deleteFile(target);
            throw failure;
        }
    }

    // Attachment claims join the surrounding ticket/comment transaction and roll back together with it.
    public void link(long uploader, long ticket, Long comment, List<Long> ids) {
        if (ids == null || ids.isEmpty()) return;
        if (ids.size() > limits.maxFilesPerMessage()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Attach up to " + limits.maxFilesPerMessage() + " files.");
        }
        if (ids.stream().anyMatch(id -> id == null || id < 1) || new HashSet<>(ids).size() != ids.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose each attachment once.");
        }
        int written = jdbc.sql("""
                UPDATE attachments SET ticket_id = :ticket, comment_id = :comment
                WHERE id IN (:ids) AND uploader_id = :uploader AND ticket_id IS NULL AND comment_id IS NULL
                  AND created_at > clock_timestamp() - interval '1 hour'
                """).param("ticket", ticket).param("comment", comment, Types.BIGINT)
                .param("ids", ids).param("uploader", uploader).update();
        if (written != ids.size()) throw missing();
    }

    public List<LinkedFile> staffFiles(long ticket) {
        return jdbc.sql(FILES + "WHERE a.ticket_id = :ticket ORDER BY a.id").param("ticket", ticket)
                .query(LinkedFile.class).list();
    }

    public List<LinkedFile> requesterFiles(long ticket, long requester) {
        return jdbc.sql(FILES + """
                JOIN tickets t ON t.id = a.ticket_id AND t.requester_id = :requester
                LEFT JOIN ticket_comments c ON c.id = a.comment_id AND c.ticket_id = t.id
                WHERE t.id = :ticket AND (a.comment_id IS NULL OR c.visibility = 'PUBLIC') ORDER BY a.id
                """).param("requester", requester).param("ticket", ticket).query(LinkedFile.class).list();
    }

    Download download(SignedInUser user, long id) {
        var file = jdbc.sql("""
                SELECT a.file_name, a.storage_name, a.content_type, a.size_bytes
                FROM attachments a
                LEFT JOIN tickets t ON t.id = a.ticket_id
                LEFT JOIN ticket_comments c ON c.id = a.comment_id AND c.ticket_id = t.id
                WHERE a.id = :id AND (
                    (a.ticket_id IS NULL AND a.uploader_id = :user AND a.created_at > now() - interval '1 hour')
                    OR (t.id IS NOT NULL AND (:staff OR
                        (t.requester_id = :user AND (a.comment_id IS NULL OR c.visibility = 'PUBLIC'))))
                )
                """).param("id", id).param("user", user.id()).param("staff", user.role() != SignedInUser.Role.REQUESTER)
                .query(Stored.class).optional().orElseThrow(Attachments::missing);
        Path path = directory.resolve(file.storageName()).normalize();
        if (!directory.equals(path.getParent()) || !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) throw missing();
        return new Download(file.fileName(), file.contentType(), file.sizeBytes(), new FileSystemResource(path));
    }

    @Scheduled(fixedDelayString = "${UPLOAD_CLEANUP_INTERVAL_MS:300000}")
    void cleanUp() {
        jdbc.sql("""
                DELETE FROM attachments WHERE ticket_id IS NULL AND created_at <= clock_timestamp() - interval '1 hour'
                RETURNING storage_name
                """).query(String.class).list().forEach(name -> deleteFile(directory.resolve(name)));
        if (!Files.isDirectory(directory)) return;
        var cutoff = Instant.now().minus(1, ChronoUnit.HOURS);
        try (var files = Files.list(directory)) {
            files.filter(path -> path.getFileName().toString().matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}"))
                    .filter(path -> oldFile(path, cutoff)).forEach(path -> {
                        if (jdbc.sql("SELECT 1 FROM attachments WHERE storage_name = :name")
                                .param("name", path.getFileName().toString()).query(Integer.class).optional().isEmpty()) {
                            deleteFile(path);
                        }
                    });
        } catch (IOException failure) {
            log.warn("Could not scan the attachment directory", failure);
        }
    }

    private static boolean oldFile(Path path, Instant cutoff) {
        try {
            return Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)
                    && Files.getLastModifiedTime(path, LinkOption.NOFOLLOW_LINKS).toInstant().isBefore(cutoff);
        } catch (IOException failure) {
            return false;
        }
    }

    private void deleteFile(Path path) {
        if (!directory.equals(path.normalize().getParent())) return;
        try {
            Files.deleteIfExists(path);
        } catch (IOException failure) {
            log.warn("Could not clean up a stored attachment", failure);
        }
    }

    private static String cleanName(String original) {
        String name = original == null ? "" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).replaceAll("[\\p{Cntrl}\\p{Cf}]", "_").strip();
        if (name.isEmpty() || name.length() > 200) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use a file name of up to 200 characters.");
        }
        return name;
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "We could not find that attachment.");
    }

    public record FileInfo(long id, String fileName, long size, String contentType) {}
    public record LinkedFile(long id, String fileName, long size, String contentType, Long commentId) {
        public FileInfo info() { return new FileInfo(id, fileName, size, contentType); }
    }
    record Limits(int maxFileMb, int maxFilesPerMessage) {}
    record Download(String fileName, String contentType, long size, FileSystemResource resource) {}
    private record Stored(String fileName, String storageName, String contentType, long sizeBytes) {}
}
