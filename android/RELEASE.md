# Android production checks

Use JDK 21 and Android SDK platform 36. On the Windows release machine, run the checks below with PowerShell and supply the path to JDK 21. Gradle caches, project cache, Android user state, temporary files, and generated native outputs use the release directory on D:. The existing SDK and existing caches stay in place.

```powershell
npm.cmd run android:production:check
.\scripts\android-release-check.ps1 -JavaHome 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.9-hotspot'
.\scripts\android-release-check.ps1 -JavaHome 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.9-hotspot' -VerifySigning
```

The signing check prompts locally for the store password and, if different, the key password. Copy `android/key.properties.example` to ignored `android/key.properties` to configure the store location and alias. The check validates that the alias unlocks a private-key entry and that the certificate matches Google Play.

Once release preparation is approved, `npm run android:production:prepare` verifies the public client environment against the existing local production deployment record and checks that the production API returns JSON. It then prepares and syncs web assets and records their SHA-256 digests. The Gradle release packaging tasks require the verified asset manifest and the registered upload signing key. The Vercel environment record and upload passwords are local inputs. Only the explicitly selected public client configuration is used by the preparation script.
