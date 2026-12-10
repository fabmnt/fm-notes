# App Android (Capacitor + Google Play Store)

`apps/mobile` envuelve el mismo núcleo `@fm-notes/app` en **Capacitor** para Android con actualizaciones OTA autohospedadas en GitHub Releases y publicación de binarios `.aab` en **Google Play Store**.

## Desarrollo local

```bash
pnpm dev:backend                 # Convex en local (o configura VITE_CONVEX_URL)
pnpm dev:mobile                  # Vista rápida en navegador (http://localhost:5175)
pnpm --filter @fm-notes/mobile sync         # Compila y sincroniza assets/plugins con Android
pnpm --filter @fm-notes/mobile open:android # Abre apps/mobile/android en Android Studio
```

Para compilar localmente un APK/AAB necesitas **JDK 21** y el **Android SDK** (instalados junto con Android Studio).

## Actualizaciones OTA vs. actualizaciones en Google Play

- **Cambios de UI y lógica web (la mayoría de PRs)**: se distribuyen automáticamente por OTA mediante `@capgo/capacitor-updater` en modo self-hosted (`autoUpdate: "off"`, sin nube externa).
  - Cuando `Desktop release` publica una release `vX.Y.Z` en GitHub, el workflow `.github/workflows/android-ota-release.yml` compila `@fm-notes/mobile`, genera `android-bundle.zip` + `android-latest.json` (con SHA-256 y `minNativeVersion`) y los adjunta a esa misma release.
  - La app instalada comprueba `android-latest.json`, verifica compatibilidad con su `versionName` nativo, descarga el zip en segundo plano y aplica al reiniciar tras esperar a `leaveGuard` (sin perder cambios pendientes en Convex).
- **Cambios nativos** (nuevos plugins de Capacitor, permisos en `AndroidManifest.xml` o subida de SDK):
  1. Actualiza `minNativeVersion` y sube `versionCode` en `apps/mobile/native-version.json`.
  2. Publica un nuevo `.aab` en Google Play con el workflow `.github/workflows/android-play-store.yml` (tag `android-vX.Y.Z` o `workflow_dispatch`).
  3. Las apps con un binario anterior omitirán automáticamente los bundles OTA que exijan un `minNativeVersion` superior hasta actualizar desde Google Play.

## Configuración inicial de Google Play Store

1. **Crear el upload keystore** (una sola vez, guárdalo en un gestor seguro, nunca en git):

   ```bash
   keytool -genkeypair -v -storetype PKCS12 \
     -keystore fm-notes-upload.jks -alias fm-notes \
     -keyalg RSA -keysize 2048 -validity 10000
   base64 -w 0 fm-notes-upload.jks
   ```

2. **Configurar secretos en GitHub Actions** (`Settings > Secrets and variables > Actions`):
   - `ANDROID_KEYSTORE_BASE64`: salida base64 del archivo `.jks`.
   - `ANDROID_KEYSTORE_PASSWORD`: contraseña del keystore.
   - `ANDROID_KEY_ALIAS`: alias de la clave (`fm-notes`).
   - `ANDROID_KEY_PASSWORD`: contraseña de la clave.
   - `PLAY_STORE_SERVICE_ACCOUNT_JSON`: JSON de la cuenta de servicio de Google Cloud vinculada a Google Play Console con permiso de publicación de releases.
   - Reutiliza `VITE_CONVEX_URL` (variable) y `CONVEX_DEPLOY_KEY` (secreto) ya usados por escritorio.

3. **Primer lanzamiento**: Google Play exige subir el primer `.aab` manualmente en Play Console (crea la ficha de `com.fabmnt.fmnotes`, activa **Play App Signing** y sube el artefacto generado por `Android Play Store release` en la pista _Internal testing_). A partir de la segunda versión, `upload_to_play_store: true` (o un tag `android-v*`) publica directamente en la pista elegida.
