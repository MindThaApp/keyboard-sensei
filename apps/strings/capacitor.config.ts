import { APP_NAME } from "./src/config/app";

/** Capacitor shell for tablets and phones. The app id is permanent once published, so it leaves the product name out. */
const config = {
  appId: "com.mindthaapp.strings",
  appName: APP_NAME,
  webDir: "dist",
};
export default config;
