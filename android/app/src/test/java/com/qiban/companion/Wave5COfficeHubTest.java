package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero {@code android.*}) unit tests for Wave 5C:
 * 1. {@link EdgeQuickRailConfig}: default "office" below "chat", hide/reorder, anti-lockout
 *    guardrail, legacy upgrade migration, tampered JSON recovery, and JSON persistence round-trip.
 * 2. {@link OfficeFileCatalogStore}: whitelist/path-traversal/32MiB guards, duplicate filename
 *    avoidance, manifest collision safety, self-healing listing, delete/clear, and strict
 *    exclusion from {@code .qbackup} v2 exports.
 */
public class Wave5COfficeHubTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    @Test
    public void edgeQuickRailConfigCustomizationGuardrailsAndMigration() {
        EdgeQuickRailConfig.Snapshot def = EdgeQuickRailConfig.defaultSnapshot();
        List<String> defIds = def.visibleSlots().stream().map(EdgeQuickRailConfig.Slot::id).toList();
        assertEquals(List.of("chat", "office", "partner", "stage", "ar", "table", "settings"), defIds);

        // Reorder "office" above "chat" and hide all non-core + other core slots
        EdgeQuickRailConfig.Snapshot cur = EdgeQuickRailConfig.moveSlot(def, "office", -1);
        assertEquals("office", cur.orderIds().get(0));
        cur = EdgeQuickRailConfig.setVisible(cur, "partner", false);
        cur = EdgeQuickRailConfig.setVisible(cur, "stage", false);
        cur = EdgeQuickRailConfig.setVisible(cur, "ar", false);
        cur = EdgeQuickRailConfig.setVisible(cur, "table", false);
        cur = EdgeQuickRailConfig.setVisible(cur, "settings", false);
        cur = EdgeQuickRailConfig.setVisible(cur, "office", false);

        // Anti-lockout guardrail: cannot hide final remaining core slot ("chat")
        assertFalse(cur.canHide("chat"));
        EdgeQuickRailConfig.Snapshot blocked = EdgeQuickRailConfig.setVisible(cur, "chat", false);
        assertEquals(List.of("chat"), blocked.visibleSlots().stream().map(EdgeQuickRailConfig.Slot::id).toList());

        // JSON persistence round-trip
        String serialized = EdgeQuickRailConfig.toJson(blocked);
        EdgeQuickRailConfig.Snapshot reloaded = EdgeQuickRailConfig.fromJson(serialized);
        assertEquals(blocked.orderIds(), reloaded.orderIds());
        assertEquals(blocked.hiddenIds(), reloaded.hiddenIds());

        // Legacy upgrade migration smoothly inserts "office" right below "chat" and visible
        String legacyJson = "{\"version\":1,\"order\":[\"chat\",\"partner\",\"stage\",\"ar\",\"table\",\"settings\"],\"hidden\":[\"table\"]}";
        EdgeQuickRailConfig.Snapshot migrated = EdgeQuickRailConfig.fromJson(legacyJson);
        assertEquals("chat", migrated.orderIds().get(0));
        assertEquals("office", migrated.orderIds().get(1));
        assertTrue(migrated.isVisible("office"));
        assertFalse(migrated.isVisible("table"));

        // Tampered JSON hiding ALL slots automatically un-hides "chat"
        String tampered = "{\"version\":1,\"knownSlots\":[\"chat\",\"office\",\"partner\",\"stage\",\"ar\",\"table\",\"settings\"],"
                + "\"order\":[\"chat\",\"office\",\"partner\",\"stage\",\"ar\",\"table\",\"settings\"],"
                + "\"hidden\":[\"chat\",\"office\",\"partner\",\"stage\",\"ar\",\"table\",\"settings\"]}";
        EdgeQuickRailConfig.Snapshot healed = EdgeQuickRailConfig.fromJson(tampered);
        assertEquals(List.of("chat"), healed.visibleSlots().stream().map(EdgeQuickRailConfig.Slot::id).toList());
    }

    @Test
    public void officeFileCatalogSecurityDedupeSelfHealAndBackupExclusion() throws Exception {
        File sandbox = folder.newFolder("w5c-catalog");
        File catalogDir = new File(sandbox, OfficeFileCatalogStore.DIRECTORY_NAME);
        AtomicLong clock = new AtomicLong(1_735_500_000_000L);
        OfficeFileCatalogStore store = new OfficeFileCatalogStore(catalogDir, () -> clock.addAndGet(1_000L));

        // 1. Whitelist & traversal rejections
        assertThrows(IOException.class, () -> store.saveFile("bad.exe", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("run.sh", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("../escape.txt", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("sub/file.docx", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("win\\file.txt", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("ctrl\u0007.txt", null, "x", null, "", "", "", "docgen", ""));
        assertThrows(IOException.class, () -> store.saveFile("noext", null, "x", null, "", "", "", "docgen", ""));

        // 2. 32 MiB hard ceiling rejection
        byte[] overLimit = new byte[OfficeFileCatalogStore.MAX_FILE_BYTES + 1];
        String overText = new String(overLimit, StandardCharsets.US_ASCII);
        assertThrows(IOException.class, () -> store.saveFile("huge.txt", null, overText, null, "", "", "", "docgen", ""));

        // 3. Valid saves, duplicate auto-numbering & manifest.json collision guard
        String fakeDocxB64 = Base64.getEncoder().encodeToString("PK\u0003\u0004docx".getBytes(StandardCharsets.UTF_8));
        OfficeFileCatalogStore.SaveResult doc1 = store.saveFile(
                "季度复盘.docx", fakeDocxB64, null, null,
                "private:office_1", "Q4 汇报讨论", "msg_1", "docgen", "2 节"
        );
        assertEquals("季度复盘.docx", doc1.entry().fileName());
        assertEquals("word", doc1.entry().category());

        OfficeFileCatalogStore.SaveResult doc2 = store.saveFile(
                "季度复盘.docx", fakeDocxB64, null, null,
                "private:office_1", "Q4 汇报讨论", "msg_2", "docgen", "2 节"
        );
        assertEquals("季度复盘 (2).docx", doc2.entry().fileName());

        OfficeFileCatalogStore.SaveResult manifestHit = store.saveFile(
                "manifest.json", null, "{\"ok\":true}", null,
                "private:office_2", "配置导出", "msg_3", "docgen", ""
        );
        assertEquals("manifest (2).json", manifestHit.entry().fileName());
        assertEquals("chart", manifestHit.entry().category());

        OfficeFileCatalogStore.SaveResult txt = store.saveFile(
                "会议纪要.txt", null, "第一行结论\n第二行待办", null,
                "private:office_2", "周例会", "msg_4", "docgen", ""
        );
        assertEquals("text", txt.entry().category());

        OfficeFileCatalogStore.SaveResult zip = store.saveFile(
                "方案打包.zip", fakeDocxB64, null, null,
                "private:office_1", "Q4 汇报讨论", "msg_5", "docgen", "3 文件"
        );
        assertEquals("zip", zip.entry().category());

        // 4. Descending createdAt order, filtering, read & share resolution
        OfficeFileCatalogStore.ListSnapshot listed = store.listFiles(null, null);
        assertEquals(5, listed.totalCount());
        assertEquals(zip.entry().id(), listed.items().get(0).id());
        assertEquals(doc1.entry().id(), listed.items().get(4).id());
        assertEquals(2, store.listFiles("word", null).items().size());
        assertEquals(1, store.listFiles(null, "周例会").items().size());

        OfficeFileCatalogStore.ReadResult readTxt = store.readFile(txt.entry().id());
        assertEquals("第一行结论\n第二行待办", readTxt.text());
        OfficeFileCatalogStore.ShareResult shared = store.resolveForShare(doc1.entry().id());
        assertTrue(shared.file().isFile());
        assertEquals("季度复盘.docx", shared.file().getName());

        // 5. Self-healing list automatically prunes entries whose disk file vanished
        File vanished = new File(catalogDir, doc2.entry().fileName());
        assertTrue(vanished.delete());
        OfficeFileCatalogStore.ListSnapshot healed = store.listFiles(null, null);
        assertEquals(4, healed.totalCount());
        assertFalse(healed.items().stream().anyMatch(e -> e.id().equals(doc2.entry().id())));

        // 6. Strict exclusion from `.qbackup` v2 export
        File archiveRoot = new File(sandbox, "archive");
        assertTrue(archiveRoot.mkdirs());
        ArchiveStore archiveStore = new ArchiveStore(archiveRoot);
        File chatStateDir = new File(sandbox, "chat-state");
        assertTrue(chatStateDir.mkdirs());
        File backupOut = new File(sandbox, "w5c-exclude-check.qbackup");
        QibanBackupV2Exporter.ExportResult exported = QibanBackupV2Exporter.exportTo(
                backupOut,
                new QibanBackupV2Exporter.ExportSources(
                        archiveStore, new Object(), null, chatStateDir, null, null, "0.49.0", null
                )
        );
        try (StreamingZipReader reader = new StreamingZipReader(exported.file())) {
            for (StreamingZipModels.ScannedEntry meta : reader.entries()) {
                assertFalse(meta.name().contains("QibanOfficeFiles"));
                assertFalse(meta.name().contains("季度复盘"));
                assertFalse(meta.name().contains("方案打包"));
            }
        }

        // 7. Delete single & clear all
        OfficeFileCatalogStore.DeleteResult del = store.deleteFile(doc1.entry().id());
        assertTrue(del.deleted());
        assertEquals(3, del.totalCount());

        int cleared = store.clearAll();
        assertEquals(3, cleared);
        OfficeFileCatalogStore.ListSnapshot empty = store.listFiles(null, null);
        assertEquals(0, empty.totalCount());
        assertEquals(0L, empty.totalBytes());
    }
}
