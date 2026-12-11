package com.example.triage.attachment;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdfparser.PDFParser;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class AttachmentType {
    private static final Map<String, String> TYPES = Map.of(
            "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif",
            "webp", "image/webp", "pdf", "application/pdf", "txt", "text/plain", "log", "text/plain",
            "csv", "text/csv", "json", "application/json");
    private static final long MAX_PIXELS = 32_000_000;

    private AttachmentType() {}

    static String validate(String name, byte[] bytes, ObjectMapper json) {
        String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = name.lastIndexOf('.') > 0 ? TYPES.get(extension) : null;
        if (type == null) throw rejected();
        try {
            if (type.startsWith("image/")) {
                validateImage(extension.equals("jpg") ? "jpeg" : extension, bytes);
            } else if (extension.equals("pdf")) {
                validatePdf(bytes);
            } else {
                String value = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
                if (value.chars().anyMatch(character -> Character.isISOControl(character)
                        && character != '\n' && character != '\r' && character != '\t' && character != '\f')) throw rejected();
                if (extension.equals("json")) {
                    var tree = json.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).readTree(bytes);
                    if (tree == null || tree.isMissingNode()) throw rejected();
                }
            }
            return type;
        } catch (ResponseStatusException invalid) {
            throw invalid;
        } catch (IOException | RuntimeException invalid) {
            throw rejected();
        }
    }

    private static void validatePdf(byte[] bytes) throws IOException {
        String header = new String(bytes, 0, Math.min(8, bytes.length), StandardCharsets.US_ASCII);
        int tailOffset = Math.max(0, bytes.length - 1024);
        String tail = new String(bytes, tailOffset, bytes.length - tailOffset, StandardCharsets.US_ASCII);
        if (!header.matches("%PDF-[12]\\.[0-9]") || bytes.length < 9 || (bytes[8] != '\n' && bytes[8] != '\r')
                || !tail.stripTrailing().endsWith("%%EOF")) {
            throw rejected();
        }

        try (var source = new RandomAccessReadBuffer(bytes);
             var document = new PDFParser(source).parse(false)) {
            var catalog = document.getDocumentCatalog().getCOSObject();
            var pages = catalog.getCOSDictionary(COSName.PAGES);
            if (!COSName.CATALOG.equals(catalog.getCOSName(COSName.TYPE))
                    || pages == null || !COSName.PAGES.equals(pages.getCOSName(COSName.TYPE))) {
                throw rejected();
            }
        } catch (InvalidPasswordException encrypted) {
            // The cross-reference and encryption information parsed successfully. Keep the encrypted PDF as uploaded.
        }
    }

    private static void validateImage(String format, byte[] bytes) throws IOException {
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var candidates = ImageIO.getImageReaders(stream);
            if (!candidates.hasNext()) throw rejected();
            var reader = candidates.next();
            try {
                if (!format.equalsIgnoreCase(reader.getFormatName())) throw rejected();
                reader.setInput(stream, true, true);
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Resize this image to 32 megapixels or less.");
                }
                if (reader.read(0) == null) throw rejected();
            } finally {
                reader.dispose();
            }
        }
    }

    private static ResponseStatusException rejected() {
        return new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                "That file type is not supported. Use an image, PDF, text or log file.");
    }
}
