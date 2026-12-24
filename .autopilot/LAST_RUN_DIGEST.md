# WonderBook Last Run Digest — Run #376
- **Timestamp (UTC):** 2026-12-24T10:24:09.508Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** yes | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M scripts/validate-content.mjs
?? public/media/sounds/
```

## OpenCode Signal / Error Tail
```
+          error(scope, `audio "${entry.audio}" must be a .ogg Opus file`);
+          error(
+          error(scope, `audio "${entry.audio}" must be Ogg Opus`);
+        error(scope, `missing attribution record for audio "${entry.audio}"`);
+          error(scope, `credit ${field} does not match attribution record for audio`);
+        error(
+          error(scope, `photo "${entry.photo}" must be a .webp plate`);
+          error(scope, `missing photo file "${entry.photo}"`);
+            error(scope, `missing attribution record for photo "${entry.photo}"`);
+            error(
+        error('sounds-attribution', `media file "${repoFile}" has no attribution record`);
+++ scripts/validate-content.mjs
@@ -1956,8 +1956,11 @@
       }
     }
   }
+  // 3b. Sound Lab clips, data and credits (T7a)
+  validateSoundLibrary(attributionByFile);
+
   // 4. Pack article field checks (public/packs/<pack>/articles.json)
   const categoryById = new Map();
   for (const [id, entry] of manifestById) {
     if (isNonEmptyString(entry.category)) categoryById.set(id, entry.category);
← Edit scripts/validate-content.mjs
Index: scripts/validate-content.mjs
===================================================================
--- scripts/validate-content.mjs
@@ -2019,8 +2019,9 @@
   console.log(
     `validate-content: OK (${stats.manifestEntries} manifest entries, ` +
       `${stats.attributionEntries} attribution records, ` +
+      `${stats.soundsEntries} sound clips with ${stats.soundsAttributionEntries} sound credits, ` +
       `${stats.packArticles} pack articles across ${stats.packsFound} pack(s))`,
   );
 }
```
