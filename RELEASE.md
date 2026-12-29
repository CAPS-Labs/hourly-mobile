# Release checklist

Hourly has only run in Expo Go so far. These are the steps a person must do
before the first real build can go to testers or to the stores. All of them
need accounts that the repository cannot set up.

## 1. Install the build tool and sign in

1. Install the Expo build tool on your machine: `npm install -g eas-cli`.
2. Sign in with your Expo account: `eas login`.
3. Connect this repository to an EAS project: `eas init` (run it once on the
   release branch). It writes the project ID into `app.json`.
4. Check the app ids in `app.json`: `com.hourlymobile.app` for iOS and Android
   is a placeholder. Change it to the id you own before the first store
   upload. Package ids cannot be changed after a store release.

## 2. Internal test build (preview)

1. Run `eas build --profile preview --platform android`. The preview profile
   makes an installable APK for internal testers.
2. Run `eas build --profile preview --platform ios`. Apple requires a
   registered device for an ad hoc build. The build tool will ask you to sign
   in to your Apple account and will register devices.
3. Install the build on a real device and try sign-in, QR camera scan, and
   the main tabs.
4. The app still uses the local mock data layer. Do not send the preview build
   to people outside the team until the server integration replaces it.

## 3. Apple Developer account (iOS)

1. Join the Apple Developer Program (paid, yearly).
2. Prepare an app record in App Store Connect with the name Hourly and the
   bundle id from `app.json`.
3. Run `eas build --profile production --platform ios`. The tool can create
   the distribution certificate and provisioning profile for you when you
   sign in with your Apple ID.
4. Upload the build to TestFlight with `eas submit --platform ios` or with
   the Transporter app.

## 4. Google Play Console (Android)

1. Create a Google Play developer account (one-time fee) and an app entry.
2. Run `eas build --profile production --platform android` to make an Android
   App Bundle (AAB).
3. Upload the AAB to a Play Console internal testing track, or run
   `eas submit --platform android` after you add a Play service account key.
4. Answer the Play data safety and content rating forms.

## 5. Store listing items

1. Take phone screenshots of the real app (at least 2 to 8 per store) on the
   sign-in, home, calendar, and project screens.
2. Write a short store description and pick the category.
3. Add a privacy policy link. Both stores require one.
4. Check that the app icon and splash look correct on a device. The icon is
   `assets/icon.png` (dark background, white clock, green hands). The adaptive
   Android icon is `assets/adaptive-icon.png`. The splash uses
   `assets/Hourly-Logo-Banner-Light.png` on `#161616`.

## 6. Optional services that need accounts

These are not in the code. Add them only after you make the accounts and add
the keys as EAS secrets or in the service dashboard, never in the repo.

- Crash and error reporting (for example Sentry or Firebase Crashlytics).
- Analytics, if the team wants usage data.
- Push notifications, if reminders are wanted later.

## 7. Before you submit

- Run `npx tsc --noEmit` and `npx expo export -p web` and make sure both pass.
- Make sure the server or mock boundary is what you want to ship. The mock
  repositories under `src/data/` are still the active data source.
- Read the EAS warning about the app version source. `app.json` sets
  `versionCode` and `buildNumber` for the first build; EAS remote versioning
  takes over after that.
