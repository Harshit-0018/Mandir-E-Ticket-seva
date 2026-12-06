// Build-time additions to app.json (ADR-041). Firebase's google-services.json (needed for Android push) is
// not kept in the repository: EAS provides it as the file environment variable GOOGLE_SERVICES_JSON.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
});
