# Priority #0 — Firebase Test Lab Android Crash/Failure

Firebase Test Lab Robo crawl failed (exit code `1`) on commit `e35c63907a8aedf7369d4b9266cba093d90b88f8`.
- **Devices tested:** `MediumPhone.arm` (API 36 portrait), `MediumTablet.arm` (API 35 landscape)

## Test Lab Output Tail
```text
WARNING: Firebase Test Lab is deprecated and will be fully shut down on September 30, 2027. To maintain your testing workflows, you can migrate to the Developer Device Platform on Google Cloud. See the Developer Device Platform Migration Guide (https://docs.cloud.google.com/developer-device-platform/device-run/migrate) and FAQ (https://docs.cloud.google.com/developer-device-platform/troubleshooting) for more details.

Have questions, feedback, or issues? Get support by visiting:
  https://firebase.google.com/support/

Uploading [/tmp/apk/app-debug.apk] to Firebase Test Lab...
ERROR: (gcloud.firebase.test.android.run) Could not copy [/tmp/apk/app-debug.apk] to [gs://test-lab-w7p7w8860p6cu-yst3a3qm51ixz/2026-12-16_05:31:35.847460_jSuy/] ResponseError 403: firebase-adminsdk-fbsvc@wonder-book-6cd95.iam.gserviceaccount.com does not have storage.objects.create access to the Google Cloud Storage object. Permission 'storage.objects.create' denied on resource '//storage.googleapis.com/projects/_/buckets/test-lab-w7p7w8860p6cu-yst3a3qm51ixz/objects/2026-12-16_05:31:35.847460_jSuy/app-debug.apk' (or it may not exist)..
```

Diagnose and fix the Android crash/ANR/WebView issue, verify `npm run build` + Playwright smoke pass, and delete this file.
