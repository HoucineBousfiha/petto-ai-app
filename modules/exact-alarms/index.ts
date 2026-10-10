import { requireOptionalNativeModule } from "expo";

type ExactAlarmsModule = {
  canScheduleExactAlarms(): boolean;
  openExactAlarmSettings(): boolean;
};

/** Android only; null on iOS and in a build made before the module was added. */
export default requireOptionalNativeModule<ExactAlarmsModule>("ExactAlarms");
