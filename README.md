# Smart Finances

An Android app that reads bank files on the phone and shows income, expenses and how installments go down month by month.
Files are read on the phone. The app only goes online to sync with Google Drive, if someone connects it.

- Reads **Cartão BB** (Banco do Brasil Ourocard), **Extrato BB** and **Extrato Bradesco** (checking accounts) files in PDF.
- Files can be chosen in the app or shared with it from another one, like the bank's.
- Entries added by hand, for what isn't on any file.
- Income and expenses by month, from every attached file, without counting card payments, or transfers between two attached accounts, twice.
- Entries grouped by category, under a chart that leads to each group.
- Your own categories, each with an icon, for one entry or for everything with the same name.
- What's on a card statement counts in its month, when it's paid. Everything else counts in the month it happened.
- A filter for only the installments, in past, current and future months, with what's left to pay.
- An entry's name, category and whether it counts are changed together, each for that entry or for all with the same name. Settings lists what was decided for a name, to undo it.
- List of files and closing dates, with a reminder on the day after if one is missing. The app recognizes the file and its month.
- Search in every month by name, original name, value or date, going from one entry found to the next.
- Past and coming months without a card statement show the installments worked out from the others.
- Backup export and import.
- Sync with Google Drive, alone or with other people, by sharing a Drive folder.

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

## Google Drive

The client ID here only works with the original signing key. If you sign the app with your own, you need your own ID. In the [Google Cloud console](https://console.cloud.google.com):

1. Create a project and enable the **Google Drive API** and the **Google Picker API**.
2. In **Google Auth Platform**, fill in the app's name and contact, choose **External**, and then **Publish app**. While it's in
   testing, only the test users you list can sign in, and they have to do it again every 7 days. Don't choose Personal:
   it only works for one Google account and can't be changed later.
3. In **Clients**, create one of type **Android**, with package `com.smartfinances.app` and the SHA-1 of your signing key
   (`keytool -list -v -keystore signing.keystore`). In its advanced settings, enable the custom URI scheme.
4. Put its client ID in `app/src/main/assets/www/js/sync/config.js`. It isn't a secret.

The only permission asked for is `drive.file`: the files and folders the person chooses, and what the app creates.

## Code

- `app/src/main/java`: file picker, reminders and the page that hosts the screens.
- `app/src/main/assets/www`: the screens. To add a screen, create a file in `js/features/` and list it in `js/app.js`.
- `js/sources.js`: the kinds of file. To support a new one, write its `detect` and `parse`.
- `js/parsers/`: one reader for each kind of file, each checked against the bank's own totals. `js/model.js` does the calculations.
- `js/sync/`: `merge.js` joins two copies item by item, `drive.js` talks to Google, `sync.js` decides when. `Net.java` only lets
  requests out to Google.
- `js/state.js`: the saved data, which is also the backup file. When its shape changes, raise `v` and convert older data there.

## Personal data

Never commit statements, backups or the signing key. `.gitignore` blocks the usual file types, but check before each commit.

## Third-party

[PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0), the [Lucide](https://lucide.dev) icons (ISC) and the [Onest](https://github.com/googlefonts/onest) font (SIL OFL 1.1); their licenses are in the repository.
