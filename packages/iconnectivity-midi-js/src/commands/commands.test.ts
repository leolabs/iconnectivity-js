import { describe, expect, it } from "vitest";
import {
  AutomaticPortRoute,
  BulkRequestCommand,
  Command,
  DeviceModeCommand,
  MIDIOperationCommand,
  NotificationClass,
  SetGroupResetMIDIGlobal,
  SetGroupResetSubID,
  automationControlAssign,
  bulkRequest,
  deviceMode,
  panicSend,
  registerNotifications,
  saveGP,
  setGroupReset,
  unregisterNotifications,
  usbhMIDIReserve,
} from ".";
import { CmdVal } from "../data-blocks/cmd-val";
import { SetCmdVal } from "../messages/set-cmd-val";

const content = (...commands: Parameters<typeof deviceMode>[] | any[]) =>
  new SetCmdVal([new CmdVal(commands as any)]).toData();

// Message content of the command examples in the reference
describe("command builders", () => {
  it("builds the EraseRebootApp example", () => {
    expect(content(deviceMode(DeviceModeCommand.EraseRebootApp))).toEqual([
      0x11, 0x00, 0x01, 0x06, 0x06, 0x01, 0x03, 0x01, 0x03,
    ]);
  });

  it("builds the SaveGP example", () => {
    expect(content(saveGP(0, 8))).toEqual([
      0x11, 0x00, 0x01, 0x08, 0x06, 0x01, 0x05, 0x02, 0x01, 0x00, 0x08,
    ]);
  });

  it("builds the SetGroup examples", () => {
    expect(
      content(
        setGroupReset(0, {
          [SetGroupResetSubID.MIDIPreset]: 0x0f,
          [SetGroupResetSubID.MIDIGlobal]: 0x07,
        })
      )
    ).toEqual([
      0x11, 0x00, 0x01, 0x0b, 0x06, 0x01, 0x08, 0x03, 0x01, 0x00, 0x01, 0x0f,
      0x02, 0x07,
    ]);
    expect(
      content(
        setGroupReset(0, {
          [SetGroupResetSubID.MIDIGlobal]: SetGroupResetMIDIGlobal.ResetUSBHost,
        })
      )
    ).toEqual([
      0x11, 0x00, 0x01, 0x09, 0x06, 0x01, 0x06, 0x03, 0x01, 0x00, 0x02, 0x01,
    ]);
    expect(() => setGroupReset(0, {})).toThrow();
  });

  it("builds the BulkRequest example", () => {
    expect(content(bulkRequest(BulkRequestCommand.BackupPreset, 3, 7))).toEqual(
      [0x11, 0x00, 0x01, 0x08, 0x06, 0x01, 0x05, 0x04, 0x04, 0x03, 0x07]
    );
    expect(() => bulkRequest(BulkRequestCommand.BackupPreset)).toThrow();
    expect(bulkRequest(BulkRequestCommand.BackupAll).args).toEqual([0]);
  });

  it("builds the Notification examples", () => {
    expect(
      content(
        registerNotifications([
          NotificationClass.NotifyMIDIMeter,
          NotificationClass.NotifyAudioMeter,
          NotificationClass.NotifyFailoverStatus,
        ])
      )
    ).toEqual([
      0x11, 0x00, 0x01, 0x09, 0x06, 0x01, 0x06, 0x05, 0x01, 0x02, 0x03, 0x06,
    ]);
    expect(content(unregisterNotifications())).toEqual([
      0x11, 0x00, 0x01, 0x07, 0x06, 0x01, 0x04, 0x05, 0x02, 0x00,
    ]);
  });

  it("builds the MIDIOperation examples", () => {
    expect(content(panicSend())).toEqual([
      0x11, 0x00, 0x01, 0x06, 0x06, 0x01, 0x03, 0x06, 0x01,
    ]);
    expect(
      content(
        automationControlAssign(
          MIDIOperationCommand.AudioAutomationControlAssign,
          1,
          AutomaticPortRoute.None
        )
      )
    ).toEqual([
      0x11, 0x00, 0x01, 0x08, 0x06, 0x01, 0x05, 0x06, 0x02, 0x01, 0x00,
    ]);
    expect(usbhMIDIReserve(5, 1, 2, 16).args).toEqual([5, 1, 2, 16]);
    expect(Command.DeviceOperation).toBe(0x07);
  });
});
