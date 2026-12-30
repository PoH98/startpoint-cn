import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

// Keep APK paths inside the archive. Only numbered SWFs are written to disk.
class ApkArchive {
    public static void main(String[] args) throws IOException {
        // Java launchers on Windows can lose characters outside the system code page.
        try (ZipFile apk = new ZipFile(Files.readString(Path.of("input.path")))) {
            if (apk.getEntry("AndroidManifest.xml") == null) throw new IOException("Missing AndroidManifest.xml");
            if (args.length == 0) {
                int index = 0;
                var entries = apk.entries();
                while (entries.hasMoreElements()) {
                    ZipEntry entry = entries.nextElement();
                    String name = entry.getName();
                    if (!name.startsWith("assets/") || !name.toLowerCase(Locale.ROOT).endsWith(".swf")) continue;
                    try (InputStream input = apk.getInputStream(entry)) {
                        Files.copy(input, Path.of(index + ".swf"));
                    }
                    Files.writeString(Path.of(index++ + ".name"), name);
                }
                return;
            }
            String target = Files.readString(Path.of(args[0] + ".name"));
            try (var out = new ZipOutputStream(new BufferedOutputStream(Files.newOutputStream(Path.of("unsigned.apk"))))) {
                var entries = apk.entries();
                while (entries.hasMoreElements()) {
                    ZipEntry entry = entries.nextElement();
                    String name = entry.getName();
                    if (name.matches("(?i)META-INF/(MANIFEST\\.MF|[^/]+\\.(SF|RSA|DSA|EC)|SIG-[^/]+)")) continue;
                    ZipEntry copy = new ZipEntry(name);
                    copy.setTime(entry.getTime());
                    boolean replace = target.equals(name);
                    if (entry.getMethod() == ZipEntry.STORED) {
                        copy.setMethod(ZipEntry.STORED);
                        if (replace) {
                            var crc = new CRC32();
                            try (var in = new CheckedInputStream(Files.newInputStream(Path.of("patched.swf")), crc)) {
                                copy.setSize(in.transferTo(OutputStream.nullOutputStream()));
                            }
                            copy.setCrc(crc.getValue());
                        } else {
                            copy.setSize(entry.getSize());
                            copy.setCrc(entry.getCrc());
                        }
                    }
                    out.putNextEntry(copy);
                    try (InputStream in = replace ? Files.newInputStream(Path.of("patched.swf")) : apk.getInputStream(entry)) {
                        in.transferTo(out);
                    }
                    out.closeEntry();
                }
            }
        }
    }
}
