// Connects the Expo project to Firebase for Android push notifications (FCM V1), without the EAS CLI.
// Runs in GitHub Actions with two repository secrets; nothing secret is printed.
//   EXPO_TOKEN                  Expo access token (expo.dev → Account settings → Access tokens)
//   FCM_SERVICE_ACCOUNT_JSON    Firebase service account key (.json) — Project settings → Service accounts
// Same GraphQL calls the EAS CLI makes (eas-cli 28: GoogleServiceAccountKeyMutation, AndroidAppCredentialsMutation).
import { readFileSync } from "node:fs";

const PROJECT_ID = JSON.parse(readFileSync(new URL("../../apps/mobile/app.json", import.meta.url))).expo.extra
  .eas.projectId;
const PACKAGE = JSON.parse(readFileSync(new URL("../../apps/mobile/app.json", import.meta.url))).expo.android
  .package;
const token = process.env.EXPO_TOKEN;
const raw = process.env.FCM_SERVICE_ACCOUNT_JSON;
if (!token || !raw)
  throw new Error("Add the EXPO_TOKEN and FCM_SERVICE_ACCOUNT_JSON repository secrets first.");

let key;
try {
  key = JSON.parse(raw);
} catch {
  throw new Error("FCM_SERVICE_ACCOUNT_JSON is not valid JSON: paste the whole Firebase key file.");
}
if (key.type !== "service_account" || !key.private_key || !key.client_email) {
  throw new Error(
    "FCM_SERVICE_ACCOUNT_JSON is not a service account key. Use Firebase → Project settings → Service accounts → Generate new private key (not google-services.json).",
  );
}

async function gql(query, variables) {
  const res = await fetch("https://api.expo.dev/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors?.length) {
    const msg = body.errors?.map((e) => e.message).join("; ") ?? `HTTP ${res.status}`;
    throw new Error(`Expo API: ${msg}`);
  }
  return body.data;
}

const { app } = await gql(
  `query App($appId: String!, $applicationIdentifier: String) {
    app { byId(appId: $appId) {
      id fullName ownerAccount { id name }
      androidAppCredentials(filter: { applicationIdentifier: $applicationIdentifier }) {
        id googleServiceAccountKeyForFcmV1 { id clientEmail }
      }
    } }
  }`,
  { appId: PROJECT_ID, applicationIdentifier: PACKAGE },
);
const project = app.byId;
console.log(`Expo project: ${project.fullName}; Android package: ${PACKAGE}`);

const existing = project.androidAppCredentials[0] ?? null;
if (existing?.googleServiceAccountKeyForFcmV1?.clientEmail === key.client_email) {
  console.log("Push is already set up with this Firebase key. Nothing to do.");
  process.exit(0);
}

const created = await gql(
  `mutation Key($input: GoogleServiceAccountKeyInput!, $accountId: ID!) {
    googleServiceAccountKey { createGoogleServiceAccountKey(googleServiceAccountKeyInput: $input, accountId: $accountId) { id } }
  }`,
  { input: { jsonKey: key }, accountId: project.ownerAccount.id },
);
const keyId = created.googleServiceAccountKey.createGoogleServiceAccountKey.id;

if (existing) {
  await gql(
    `mutation Set($id: ID!, $keyId: ID!) {
      androidAppCredentials { setGoogleServiceAccountKeyForFcmV1(id: $id, googleServiceAccountKeyId: $keyId) { id } }
    }`,
    { id: existing.id, keyId },
  );
} else {
  await gql(
    `mutation Create($input: AndroidAppCredentialsInput!, $appId: ID!, $applicationIdentifier: String!) {
      androidAppCredentials { createAndroidAppCredentials(androidAppCredentialsInput: $input, appId: $appId, applicationIdentifier: $applicationIdentifier) { id } }
    }`,
    {
      input: { googleServiceAccountKeyForFcmV1Id: keyId },
      appId: project.id,
      applicationIdentifier: PACKAGE,
    },
  );
}
console.log("Done: Expo can now send Android push notifications through Firebase (FCM V1).");
