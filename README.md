# Smart Finances

An Android app that reads bank files on the phone and shows income, expenses and how installments go down month by month.
It has no internet permission: statements never leave the phone.

- Reads **Cartão BB** (Banco do Brasil Ourocard), **Extrato BB** and **Extrato Bradesco** (checking accounts) files in PDF.
- Transfers between those accounts are recognized and left out of the totals.
- Income and expenses by month, from every attached file, without counting card payments or automatic savings twice.
- Entries grouped by category or day, under a chart that leads to each group.
- Your own categories, each with an icon, for one entry or for everything with the same name.
- Installments of past, current and future months, on the day each one is charged.
- An entry renamed or ignored on one screen changes on the others. A name is used everywhere it appears.
- List of files and closing dates, with a reminder on the day after if one is missing. The app recognizes the file and its month.
- Backup export and import.

## Build

`./build.sh` makes a signed `SmartFinances.apk` without Android Studio. The packages it needs are listed at the top of the script.

It needs your own signing key, which must stay out of the repository:

```sh
openssl rand -hex 16 > signing.password
keytool -genkeypair -keystore signing.keystore -storetype PKCS12 -storepass "$(cat signing.password)" \
  -alias app -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Smart Finances"
```

Keep that key safe: Android only installs an update over the current app if it is signed with the same key.
For each update, raise `versionCode` in `app/src/main/AndroidManifest.xml`.

## Code

- `app/src/main/java`: file picker, reminders and the page that hosts the screens.
- `app/src/main/assets/www`: the screens. To add a feature, create a file in `js/features/` and list it in `js/app.js`.
- `js/sources.js`: the kinds of file. To support a new one, write its `detect` and `parse`.
- `js/parsers/`: one reader for each kind of file, each checked against the bank's own totals. `js/model.js` does the calculations.
- `js/state.js`: the saved data, which is also the backup file. When its shape changes, raise `v` and convert older data there.

## Personal data

Never commit statements, backups or the signing key. `.gitignore` blocks the usual file types, but check before each commit.

## Third-party

[PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0), the [Lucide](https://lucide.dev) icons (ISC) and the [Onest](https://github.com/googlefonts/onest) font (SIL OFL 1.1); their licenses are in the repository.
