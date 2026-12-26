# Portfolio Location Companion (Android)

This optional Android companion provides the background GPS capability that a normal browser tab cannot provide. It connects to the portfolio's private admin tracker with a one-time pairing code.

## Build and install

The GitHub Actions workflow `.github/workflows/build-location-companion.yml` builds a debug APK and uploads it as `portfolio-location-companion-android`.

1. Open the repository's Actions tab and select **Build Android Location Companion**.
2. Open the latest successful run and download the `portfolio-location-companion-android` artifact.
3. Extract the ZIP and install `app-debug.apk` on the Android device. Android may ask you to allow installation from that source.

## Pair the device

1. Open the portfolio and sign in to its admin panel.
2. In **Live location tracking**, choose **Pair Android companion**.
3. Copy the one-time eight-digit code. It expires after ten minutes and can be used once.
4. Open the companion app, confirm the portfolio address, enter the code, and press **Pair this device**.

## Start background location sharing

1. In Android App info → Permissions → Location, choose **Allow all the time**. Also allow notifications.
2. Open the companion app and press **Start background location**.
3. Keep the ongoing **Portfolio location sharing is on** notification visible. It includes a Stop action.
4. Open the portfolio admin panel to see the device's latest position and update time on the private map.

The service updates the latest position approximately every 15–30 seconds when the device can obtain a position. It continues independently of the portfolio browser tab. Android may still restrict location because of system battery management, manufacturer-specific background controls, disabled GPS, or revoked permissions. Allow unrestricted/background operation for the companion in device battery settings where available.

## Privacy and control

- No location is sent until the user pairs the device and presses Start.
- Android displays a persistent notification while sharing is active.
- Stop from the notification or companion app. The admin panel can also stop server-side updates or revoke the paired device.
- The location endpoint requires the paired device's random bearer credential. The server stores only its SHA-256 hash.
- Exact coordinates are returned only to an authenticated portfolio admin; they are not displayed on the public profile map.
- Only the latest point is retained. This implementation does not create a route-history timeline.
- Unpairing the device invalidates its credential immediately.
