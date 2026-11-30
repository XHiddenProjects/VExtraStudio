#!/usr/bin/env node
/* Makes the generated Android project sign its release build with the keystore in gen/android/keystore.properties.
 *   node scripts/android-signing.js        (run after `tauri android init`)
 * Exits 1 when the generated file does not look as expected, so the workflow can fall back to the debug-signed APK. */
'use strict';
const fs = require('fs');
const file = process.argv[2] || 'src-tauri/gen/android/app/build.gradle.kts';
if (!fs.existsSync(file)) { console.error('not found: ' + file); process.exit(1); }
let s = fs.readFileSync(file, 'utf8');
if (s.includes('keystore.properties')) { console.log('already patched'); process.exit(0); }
const head = 'import java.io.FileInputStream\nimport java.util.Properties\n';
const block = `    signingConfigs {
        create("release") {
            val p = Properties()
            p.load(FileInputStream(rootProject.file("keystore.properties")))
            keyAlias = p["keyAlias"] as String
            keyPassword = p["keyPassword"] as String
            storeFile = file(p["storeFile"] as String)
            storePassword = p["storePassword"] as String
        }
    }
`;
if (!/^\s*buildTypes\s*\{/m.test(s) || !/getByName\("release"\)\s*\{/.test(s)) { console.error('the generated build.gradle.kts has a different shape than expected'); process.exit(1); }
s = s.replace(/^(\s*)buildTypes\s*\{/m, (m) => block + m);
s = s.replace(/getByName\("release"\)\s*\{/, (m) => m + '\n            signingConfig = signingConfigs.getByName("release")');
fs.writeFileSync(file, head + s);
console.log('release signing added to ' + file);
