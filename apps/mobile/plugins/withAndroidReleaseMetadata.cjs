const { withAndroidManifest, withAppBuildGradle } = require("@expo/config-plugins");

function withAndroidReleaseMetadata(config) {
  const version = config.version;
  const versionCode = config.android?.versionCode;
  if (!version || !Number.isInteger(versionCode)) {
    throw new Error("Android release metadata requires Expo version and android.versionCode.");
  }

  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    const codePattern = /^(\s*versionCode\s+)\d+/m;
    const namePattern = /^(\s*versionName\s+)["'][^"']+["']/m;
    if (!codePattern.test(contents) || !namePattern.test(contents)) {
      throw new Error("Could not locate Android versionCode/versionName in app/build.gradle.");
    }
    contents = contents.replace(codePattern, (_match, prefix) => `${prefix}${versionCode}`);
    mod.modResults.contents = contents.replace(namePattern, (_match, prefix) => `${prefix}"${version}"`);
    return mod;
  });

  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) throw new Error("Android manifest has no application element.");
    application.$["android:usesCleartextTraffic"] = "false";
    return mod;
  });

  return config;
}

module.exports = withAndroidReleaseMetadata;
