# Todo

Alleen wat nog open is; de geschiedenis staat in git.

## Android-app

- [ ] **Rooktest API 23 faalt, dus geen release.** Sleutel en de vier secrets staan er sinds 2026-12-20
  (sleutel + wachtwoord: `E:\werk\androidApps\_sleutels\kinderwoordjes\`, ook in een back-up zetten);
  `Main` bevat de Android-app al. Maar `rooktest (23, x86)` geeft "tegel Dieren niet gevonden": de
  schermindeling toont alleen een systeemvenster (`package="android"`), dus een dialoog of crash over
  de app. Ook de runs van 14 en 16 december faalden. Kijk eerst of het aan de letterspelletjes-commits
  ligt; API 29 en 34 draaiden nog. Daarna de run opnieuw starten: de eerste release komt op
  <https://github.com/abons/Kinderwoordjes/releases/latest/download/kinderwoordjes.apk>.
