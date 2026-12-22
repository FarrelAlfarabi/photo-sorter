const { withAppBuildGradle } = require("expo/config-plugins");

const START = "    androidResources {\n";
const LINE = "        noCompress += ['onnx']\n";

/** The models are read straight from the app file, and that only works when Android did not pack them. */
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    const { contents } = c.modResults;
    if (contents.includes(LINE)) return c;
    if (!contents.includes(START)) throw new Error("keepModelsUnpacked: no androidResources block in app/build.gradle");
    c.modResults.contents = contents.replace(START, START + LINE);
    return c;
  });
