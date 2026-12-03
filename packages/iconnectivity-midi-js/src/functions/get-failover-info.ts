import { ParmList } from "../data-blocks/parm-list";
import { DataClassType, DeviceFeature, USBPortStatus } from "../data-classes";
import { getParmVal } from "../messages/get-parm-val";
import { MessageOptions } from "../send-message";

export interface AutomaticFailoverState {
  armed: boolean;
  alarm: boolean;
  scene: number;
  mainAudioState: USBPortStatus;
  mainMidiState: USBPortStatus;
  backupAudioState: USBPortStatus;
  backupMidiState: USBPortStatus;
}

export const getFailoverInfo = async (
  params: MessageOptions
): Promise<AutomaticFailoverState> => {
  const res = await getParmVal({
    ...params,
    dataType: DataClassType.DeviceFeature,
    parmList: new ParmList([
      DeviceFeature.SceneNumber,
      DeviceFeature.FailoverArmStatus,
      DeviceFeature.FailoverAlarmStatus,
      DeviceFeature.FailoverUSBPortStatus,
    ]),
  });

  const value = (id: DeviceFeature) => {
    const data = res.getValue(id);
    if (!data) {
      throw new Error(`Device didn't return ${DeviceFeature[id]}`);
    }
    return data;
  };

  const portStatus = value(DeviceFeature.FailoverUSBPortStatus);

  return {
    alarm: Boolean(value(DeviceFeature.FailoverAlarmStatus)[0]),
    armed: Boolean(value(DeviceFeature.FailoverArmStatus)[0]),
    scene: value(DeviceFeature.SceneNumber)[0],
    mainAudioState: portStatus[0],
    mainMidiState: portStatus[1],
    backupAudioState: portStatus[2],
    backupMidiState: portStatus[3],
  };
};
