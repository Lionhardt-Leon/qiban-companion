package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;
import java.util.zip.Deflater;

/**
 * Pure-JVM (zero android.*) raw ZIP binary builder for testing exact iOS 2-4A frames
 * ({@code flags = 0x0800}, zero Data Descriptor), Zip Slip paths, Unix symlinks,
 * and forged-header real-time Zip Bombs.
 */
final class RawZipTestBuilder {
    private RawZipTestBuilder() {}

    record EntrySpec(
            String name,
            int method,
            byte[] uncompressed,
            String stateKey,
            long externalAttributes,
            long forgedDeclaredUncompSize
    ) {
        static EntrySpec deflate(String name, byte[] data, String stateKey) {
            return new EntrySpec(name, 8, data, stateKey, 0L, -1L);
        }

        static EntrySpec store(String name, byte[] data, String stateKey) {
            return new EntrySpec(name, 0, data, stateKey, 0L, -1L);
        }
    }

    static byte[] buildManifestJson(
            String platform,
            boolean nativeStickers,
            int chars,
            int convs,
            int buckets,
            int msgs,
            int stateKeys,
            int mediaFiles,
            List<EntrySpec> specs
    ) throws Exception {
        Map<String, QibanBackupManifest.EntrySpec> map = new LinkedHashMap<>();
        for (EntrySpec s : specs) {
            map.put(s.name(), new QibanBackupManifest.EntrySpec(
                    s.uncompressed().length,
                    ChatMessageStoreCodec.sha256Hex(s.uncompressed()),
                    s.method() == 0 ? "store" : "deflate",
                    s.stateKey()
            ));
        }
        return new QibanBackupManifest(
                QibanBackupPolicy.ZIP_FORMAT_ID,
                2,
                3,
                UnifiedMemoryWalPolicy.isoNow(),
                platform,
                "0.49.0",
                msgs > 0 ? "sqlite" : "empty",
                QibanBackupPolicy.excludedVaultKeysSorted(),
                QibanBackupPolicy.excludedAuxiliaryKeysSorted(),
                new QibanBackupManifest.Counts(chars, convs, buckets, msgs, stateKeys, mediaFiles),
                new QibanBackupManifest.MediaCoverage(
                        nativeStickers,
                        QibanBackupPolicy.MEDIA_INDEXEDDB_STATUS,
                        QibanBackupPolicy.MEDIA_RESERVED_PREFIX
                ),
                map
        ).toCanonicalUtf8Bytes();
    }

    /** Writes standard ZIP32 frames with flags = 0x0800 (UTF-8, zero Data Descriptor). */
    static void writeRawZip(File dest, List<EntrySpec> specs) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ByteArrayOutputStream cd = new ByteArrayOutputStream();
        for (EntrySpec s : specs) {
            byte[] nameBytes = s.name().getBytes(StandardCharsets.UTF_8);
            CRC32 crc = new CRC32();
            crc.update(s.uncompressed());
            byte[] payload = s.method() == 8 ? rawDeflate(s.uncompressed()) : s.uncompressed();
            long declaredUncomp = s.forgedDeclaredUncompSize() >= 0L
                    ? s.forgedDeclaredUncompSize()
                    : s.uncompressed().length;
            long localOff = out.size();

            putU32(out, 0x04034b50L);
            putU16(out, 20);
            putU16(out, 0x0800);
            putU16(out, s.method());
            putU16(out, 0);
            putU16(out, 0);
            putU32(out, crc.getValue());
            putU32(out, payload.length);
            putU32(out, declaredUncomp);
            putU16(out, nameBytes.length);
            putU16(out, 0);
            out.write(nameBytes);
            out.write(payload);

            putU32(cd, 0x02014b50L);
            putU16(cd, (3 << 8) | 20);
            putU16(cd, 20);
            putU16(cd, 0x0800);
            putU16(cd, s.method());
            putU16(cd, 0);
            putU16(cd, 0);
            putU32(cd, crc.getValue());
            putU32(cd, payload.length);
            putU32(cd, declaredUncomp);
            putU16(cd, nameBytes.length);
            putU16(cd, 0);
            putU16(cd, 0);
            putU16(cd, 0);
            putU16(cd, 0);
            putU32(cd, s.externalAttributes());
            putU32(cd, localOff);
            cd.write(nameBytes);
        }
        long cdOff = out.size();
        byte[] cdBytes = cd.toByteArray();
        out.write(cdBytes);
        putU32(out, 0x06054b50L);
        putU16(out, 0);
        putU16(out, 0);
        putU16(out, specs.size());
        putU16(out, specs.size());
        putU32(out, cdBytes.length);
        putU32(out, cdOff);
        putU16(out, 0);
        try (FileOutputStream fos = new FileOutputStream(dest)) {
            fos.write(out.toByteArray());
        }
    }

    private static byte[] rawDeflate(byte[] input) {
        Deflater def = new Deflater(Deflater.DEFAULT_COMPRESSION, true);
        def.setInput(input);
        def.finish();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        while (!def.finished()) {
            int n = def.deflate(buf);
            if (n > 0) {
                bos.write(buf, 0, n);
            }
        }
        def.end();
        return bos.toByteArray();
    }

    private static void putU16(ByteArrayOutputStream out, int v) {
        out.write(v & 0xFF);
        out.write((v >>> 8) & 0xFF);
    }

    private static void putU32(ByteArrayOutputStream out, long v) {
        out.write((int) (v & 0xFF));
        out.write((int) ((v >>> 8) & 0xFF));
        out.write((int) ((v >>> 16) & 0xFF));
        out.write((int) ((v >>> 24) & 0xFF));
    }
}
