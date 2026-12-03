import {
  AutomaticPortRoute,
  AutomationControlAssignCommand,
  DeviceModeCommand,
  SetGroupResetSubID,
  automationControlAssign,
  deviceMode,
  kybdRptGrpSend,
  midiGobSend,
  panicSend,
  setGroupReset,
  usbhMIDIReserve,
} from "../commands";
import { CommandValue } from "../data-blocks/cmd-val";
import { setCmdVal } from "../messages/set-cmd-val";
import { MessageOptions } from "../send-message";

/**
 * Executes one or more commands on the device (see the builders in `commands`,
 * e.g. `saveGlobal()` or `loadPreset(0, 2)`). Throws an `AckError` if the device
 * returns an error.
 */
export const executeCommands = ({
  commands,
  ...params
}: MessageOptions & { commands: CommandValue | CommandValue[] }) =>
  setCmdVal({ ...params, commands });

/** Reboots, factory resets or shuts down the device. */
export const rebootDevice = ({
  mode = DeviceModeCommand.RebootApp,
  ...params
}: MessageOptions & { mode?: DeviceModeCommand }) =>
  executeCommands({ ...params, commands: deviceMode(mode) });

/** Resets groups of parameters in RAM to their default values. */
export const resetParameters = ({
  area = 0,
  groups,
  ...params
}: MessageOptions & {
  area?: number;
  groups: Partial<Record<SetGroupResetSubID, number>>;
}) => executeCommands({ ...params, commands: setGroupReset(area, groups) });

/** Sends a MIDI panic message. */
export const sendPanic = (params: MessageOptions) =>
  executeCommands({ ...params, commands: panicSend() });

/** Sends a MIDI-Gob. */
export const sendMIDIGob = ({
  midiGobId,
  ...params
}: MessageOptions & { midiGobId: number }) =>
  executeCommands({ ...params, commands: midiGobSend(midiGobId) });

/** Sends a keyboard report group. */
export const sendKeyboardReportGroup = ({
  kybdRptGrpId,
  ...params
}: MessageOptions & { kybdRptGrpId: number }) =>
  executeCommands({ ...params, commands: kybdRptGrpSend(kybdRptGrpId) });

/**
 * Assigns the MIDI channel and controller ID of the next CC message sent to
 * the Automation Control port to an automation control. Use target 0 to cancel.
 */
export const assignAutomationControl = ({
  command,
  target,
  route = AutomaticPortRoute.None,
  ...params
}: MessageOptions & {
  command: AutomationControlAssignCommand;
  target: number;
  route?: AutomaticPortRoute;
}) =>
  executeCommands({
    ...params,
    commands: automationControlAssign(command, target, route),
  });

/**
 * Connects a USB host controller port to a MIDI port on a hosted USB-MIDI
 * device. Omit the controller to delete the reservation.
 */
export const reserveUSBHostMIDIPort = ({
  midiPortId,
  controllerId = 0,
  usbhMidiId = 0,
  hostedPort = 0,
  ...params
}: MessageOptions & {
  midiPortId: number;
  controllerId?: number;
  usbhMidiId?: number;
  hostedPort?: number;
}) =>
  executeCommands({
    ...params,
    commands: usbhMIDIReserve(midiPortId, controllerId, usbhMidiId, hostedPort),
  });
