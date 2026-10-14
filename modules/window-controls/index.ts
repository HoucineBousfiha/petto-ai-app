import { requireOptionalNativeModule } from "expo";

type WindowControlsModule = {
  /** Makes room at the top for the iPad window controls, if they're showing. */
  keepClear(): Promise<void>;
};

/** iOS only; null on Android and in a build made before the module was added. */
export default requireOptionalNativeModule<WindowControlsModule>("WindowControls");
