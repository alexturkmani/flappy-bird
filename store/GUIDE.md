# Putting Feather & Rust on Google Play

## Before you start

1. **Decide the app ID.** It is `com.featherandrust.game`, set in `android/app/build.gradle`. It can never change after the first upload.
2. **Keep the upload key safe.** `upload-key.jks` and `keystore.properties` sign every version. Store both somewhere private with a backup. They must never go into this repository (`.gitignore` blocks them).
3. **Put the privacy policy online.** Replace `DEVELOPER NAME` and `CONTACT EMAIL` in `store/privacy.html`, then host it at any public web address.
4. **Play it on a real phone**, ideally one cheap one and one good one.

## In Play Console

1. Create a developer account at https://play.google.com/console (one-off fee, identity check).
2. **Create app**: name Feather & Rust, Game, Free.
3. Fill in **Store listing** and **App content** from `store/listing.md`.
4. **Test and release > Testing > Internal testing**: upload the `.aab` file and accept Play App Signing. Install it from the link on your own phone.
5. **Closed testing.** Personal accounts created after 13 November 2023 need at least 12 testers who stay opted in for 14 days in a row before they can apply for production. See https://support.google.com/googleplay/android-developer/answer/14151465
6. Apply for production access, then release. A staged rollout lets you stop if crashes appear.

## Building a new version

1. Change the game as usual. The Android build copies it in by itself.
2. In `android/app/build.gradle`, raise `versionCode` by one and set `versionName`.
3. Put `upload-key.jks` and `keystore.properties` in `android/`, and set `storeFile=upload-key.jks` in the second one.
4. Open the `android` folder in Android Studio and choose **Build > Generate Signed App Bundle**, or run `./gradlew bundleRelease` there. The result is `android/app/build/outputs/bundle/release/app-release.aab`.

New store pictures: `node store/art.js icon`, `feature`, `phone` or `tablet` (needs Playwright).
