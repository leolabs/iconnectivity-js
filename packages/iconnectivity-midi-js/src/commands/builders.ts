import {
  AutomaticPortRoute,
  BulkRequestCommand,
  Command,
  DeviceModeCommand,
  DeviceOperationCommand,
  FailoverAutomationControl,
  LoadPresetDirection,
  MIDIOperationCommand,
  NotificationClass,
  NotificationCommand,
  SaveLoadInitCommand,
  SetGroupCommand,
  SetGroupResetSubID,
} from ".";
import type { CommandValue } from "../data-blocks/cmd-val";

// Typed builders for the command value blocks of every command. The results can
// be passed to `executeCommands`, `setCmdVal` or a `CmdVal` data block.

const byte = (value: number, name: string) => {
  if (!Number.isInteger(value) || value < 0 || value > 0x7f) {
    throw new Error(`${name} must be between 0 and 127, but is ${value}`);
  }
  return value;
};

const cmd = (
  id: Command,
  value: number,
  args: number[] = []
): CommandValue => ({
  id,
  value,
  args,
});

/** DeviceMode: change the device’s operating mode (reboot, factory reset, shutdown). */
export const deviceMode = (mode: DeviceModeCommand) =>
  cmd(Command.DeviceMode, mode);

/** SaveLoadInit: save global and preset parameters from RAM to a preset. */
export const saveGP = (srcArea: number, dstPreset: number) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.SaveGP, [
    byte(srcArea, "Area"),
    byte(dstPreset, "Preset"),
  ]);

/** SaveLoadInit: save global parameters from RAM to non-volatile storage. */
export const saveGlobal = (srcArea = 0) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.SaveGlobal, [
    byte(srcArea, "Area"),
  ]);

/** SaveLoadInit: save preset parameters from RAM to a preset. */
export const savePreset = (srcArea: number, dstPreset: number) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.SavePreset, [
    byte(srcArea, "Area"),
    byte(dstPreset, "Preset"),
  ]);

/** SaveLoadInit: initialize all global parameters in RAM to factory defaults. */
export const initGlobalRAM = (area = 0) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.InitGlobalRAM, [
    byte(area, "Area"),
  ]);

/** SaveLoadInit: initialize all preset parameters in RAM to factory defaults. */
export const initPresetRAM = (area = 0) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.InitPresetRAM, [
    byte(area, "Area"),
  ]);

/** SaveLoadInit: initialize all global parameters in non-volatile storage. */
export const initGlobalNV = () =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.InitGlobalNV);

/** SaveLoadInit: initialize a preset in non-volatile storage. */
export const initPresetNV = (preset: number) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.InitPresetNV, [
    byte(preset, "Preset"),
  ]);

/** SaveLoadInit: load global and preset parameters from a preset into RAM. */
export const loadGP = (dstArea: number, srcPreset: number) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.LoadGP, [
    byte(dstArea, "Area"),
    byte(srcPreset, "Preset"),
  ]);

/** SaveLoadInit: load all globals from non-volatile storage into RAM. */
export const loadGlobal = (dstArea = 0) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.LoadGlobal, [
    byte(dstArea, "Area"),
  ]);

/** SaveLoadInit: load preset parameters from a preset into RAM. */
export const loadPreset = (dstArea: number, srcPreset: number) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.LoadPreset, [
    byte(dstArea, "Area"),
    byte(srcPreset, "Preset"),
  ]);

/** SaveLoadInit: load the next or previous preset into RAM. */
export const loadPresetNP = (dstArea: number, direction: LoadPresetDirection) =>
  cmd(Command.SaveLoadInit, SaveLoadInitCommand.LoadPresetNP, [
    byte(dstArea, "Area"),
    direction,
  ]);

/**
 * SetGroup: reset parameters in RAM to default values. `groups` maps
 * SetGroupReset sub-IDs to bitmaps (see the SetGroupReset* enums).
 */
export const setGroupReset = (
  area: number,
  groups: Partial<Record<SetGroupResetSubID, number>>
) => {
  const blocks = Object.entries(groups)
    .filter((entry): entry is [string, number] => entry[1] !== undefined)
    .sort(([a], [b]) => Number(a) - Number(b))
    .flatMap(([subId, bitmap]) => [Number(subId), byte(bitmap, "Bitmap")]);

  if (blocks.length === 0) {
    throw new Error("At least one SetGroupReset parameter block is required");
  }

  return cmd(Command.SetGroup, SetGroupCommand.Reset, [
    byte(area, "Area"),
    ...blocks,
  ]);
};

/**
 * BulkRequest: start a backup operation. `port` is the MIDI port to use
 * (0 = the port the request is sent on). BackupPreset and BackupGlobalPreset
 * require a preset number.
 */
export const bulkRequest = (
  command: BulkRequestCommand,
  port = 0,
  preset?: number
) => {
  const needsPreset =
    command === BulkRequestCommand.BackupPreset ||
    command === BulkRequestCommand.BackupGlobalPreset;

  if (!needsPreset) {
    return cmd(Command.BulkRequest, command, [byte(port, "MIDI port")]);
  }

  if (preset === undefined) {
    throw new Error(`${BulkRequestCommand[command]} requires a preset number`);
  }

  return cmd(Command.BulkRequest, command, [
    byte(port, "MIDI port"),
    byte(preset, "Preset"),
  ]);
};

/** Notification: register one or more notification classes. */
export const registerNotifications = (classes: NotificationClass[]) =>
  cmd(Command.Notification, NotificationCommand.Register, classes);

/** Notification: unregister one or more notification classes. */
export const unregisterNotifications = (
  classes: NotificationClass[] = [NotificationClass.NotifyAll]
) => cmd(Command.Notification, NotificationCommand.Unregister, classes);

/** MIDIOperation: send a Panic message. */
export const panicSend = () =>
  cmd(Command.MIDIOperation, MIDIOperationCommand.PanicSend);

/** MIDIOperation: send a MIDI-Gob. */
export const midiGobSend = (midiGobId: number) =>
  cmd(Command.MIDIOperation, MIDIOperationCommand.MIDIGobSend, [
    byte(midiGobId, "MIDI-Gob ID"),
  ]);

/**
 * MIDIOperation: connect a USB host controller port to a MIDI port on a hosted
 * USB-MIDI device. Pass 0 for `controllerId`, `usbhMidiId` and `hostedPort`
 * to delete the reservation.
 */
export const usbhMIDIReserve = (
  midiPortId: number,
  controllerId: number,
  usbhMidiId: number,
  hostedPort: number
) =>
  cmd(Command.MIDIOperation, MIDIOperationCommand.USBHMIDIReserve, [
    byte(midiPortId, "MIDI port ID"),
    byte(controllerId, "USB host controller ID"),
    byte(usbhMidiId, "USBHMIDIID"),
    byte(hostedPort, "Hosted MIDI port"),
  ]);

/** Automation control assignment commands of the MIDIOperation command. */
export type AutomationControlAssignCommand =
  | MIDIOperationCommand.AudioAutomationControlAssign
  | MIDIOperationCommand.FailoverAutomationControlAssign
  | MIDIOperationCommand.PanicAutomationControlAssign
  | MIDIOperationCommand.MIDIGobAutomationControlAssign
  | MIDIOperationCommand.HardwareOutputAutomationControlAssign
  | MIDIOperationCommand.KybdRptGrpAutomationControlAssign
  | MIDIOperationCommand.AudioGlobalMuteAutomationControlAssign;

/**
 * MIDIOperation: assign the MIDI channel and controller ID of the next CC
 * message sent to the Automation Control port to an automation control.
 * `target` is the ACAID, {@link FailoverAutomationControl}, MIDI-Gob ID, HWPortID
 * or KybdRptGrpID depending on the command (1 for panic and global mute).
 * Use 0 to cancel a previous assignment.
 */
export const automationControlAssign = (
  command: AutomationControlAssignCommand,
  target: number | FailoverAutomationControl,
  route: AutomaticPortRoute = AutomaticPortRoute.None
) => cmd(Command.MIDIOperation, command, [byte(target, "Target"), route]);

/** DeviceOperation: send a keyboard report group. */
export const kybdRptGrpSend = (kybdRptGrpId: number) =>
  cmd(Command.DeviceOperation, DeviceOperationCommand.KybdRptGrpSend, [
    byte(kybdRptGrpId, "Keyboard report group ID"),
  ]);
