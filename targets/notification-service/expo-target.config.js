// iOS notification service extension: attaches the pet's picture to a care
// reminder before it shows. Android shows the picture without one.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = () => ({
  type: "notification-service",
  // Expo SDK 57's minimum, the same as the app's.
  deploymentTarget: "16.4",
});
