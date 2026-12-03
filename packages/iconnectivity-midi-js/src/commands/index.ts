export enum Command {
  /** Used to change a device’s operating mode, see {@link DeviceModeCommand}. */
  DeviceMode = 0x01,
  /**
   * Used to manage globals and presets between RAM and non-volatile storage,
   * see {@link SaveLoadInitCommand}.
   */
  SaveLoadInit = 0x02,
  /** Used to set a group of parameters to a predefined state, see {@link SetGroupCommand}. */
  SetGroup = 0x03,
  /** Used to start a bulk data transfer operation, see {@link BulkRequestCommand}. */
  BulkRequest = 0x04,
  /** Used to register for automatic parameter updates, see {@link NotificationCommand}. */
  Notification = 0x05,
  /** Used to trigger MIDI operations, functions, and events, see {@link MIDIOperationCommand}. */
  MIDIOperation = 0x06,
  /** Used to trigger device operations, functions, and events, see {@link DeviceOperationCommand}. */
  DeviceOperation = 0x07,
}

/**
 * Values of the DeviceMode command. All mode changes will result in a loss of
 * any global and preset parameters residing in volatile storage (RAM).
 */
export enum DeviceModeCommand {
  /** Reboot device into application mode. */
  RebootApp = 0x01,
  /** Reboot device into bootloader mode. */
  RebootBL = 0x02,
  /** Erase all user settings (factory defaults) and reboot into application mode. */
  EraseRebootApp = 0x03,
  /** Erase all user settings (factory defaults) and reboot into bootloader mode. */
  EraseRebootBL = 0x04,
  /** Power down device. It can only be restarted by toggling power or pressing the power button. */
  Shutdown = 0x05,
}

/**
 * Values of the SaveLoadInit command. For the area argument, 0 always refers to
 * the work area and 1 – N refers to one of the shadow areas.
 */
export enum SaveLoadInitCommand {
  /** Save global and preset parameters in RAM to non-volatile storage. Args: source area, destination preset. */
  SaveGP = 0x01,
  /** Save global parameters in RAM to non-volatile storage. Args: source area. */
  SaveGlobal = 0x02,
  /** Save preset parameters in RAM to non-volatile storage. Args: source area, destination preset. */
  SavePreset = 0x03,
  /** Initialize all global parameters in RAM to factory defaults. Args: area. */
  InitGlobalRAM = 0x11,
  /** Initialize all preset parameters in RAM to factory defaults. Args: area. */
  InitPresetRAM = 0x12,
  /** Initialize all global parameters in non-volatile storage to factory defaults. */
  InitGlobalNV = 0x13,
  /** Initialize the preset parameters of a preset in non-volatile storage. Args: preset. */
  InitPresetNV = 0x14,
  /** Load global and preset parameters from non-volatile storage into RAM. Args: destination area, source preset. */
  LoadGP = 0x41,
  /** Load all globals from non-volatile storage into RAM. Args: destination area. */
  LoadGlobal = 0x42,
  /** Load preset parameters from non-volatile storage into RAM. Args: destination area, source preset. */
  LoadPreset = 0x43,
  /** Load the next or previous preset into RAM. Args: destination area, {@link LoadPresetDirection}. */
  LoadPresetNP = 0x44,
}

/** Direction argument of the {@link SaveLoadInitCommand.LoadPresetNP} command. */
export enum LoadPresetDirection {
  /** Load next preset (increment), no wraparound. */
  Next = 0,
  /** Load next preset (increment), with wraparound. */
  NextWrap = 1,
  /** Load previous preset (decrement), no wraparound. */
  Previous = 2,
  /** Load previous preset (decrement), with wraparound. */
  PreviousWrap = 3,
}

/** Values of the SetGroup command. */
export enum SetGroupCommand {
  /**
   * Resets global and preset parameters in RAM to default values.
   * Args: destination area, one or more SetGroupReset parameter blocks.
   */
  Reset = 0x01,
}

/** Sub-IDs of the SetGroupReset parameter block. */
export enum SetGroupResetSubID {
  /** MIDI preset parameters, see {@link SetGroupResetMIDIPreset}. */
  MIDIPreset = 0x01,
  /** MIDI global parameters, see {@link SetGroupResetMIDIGlobal}. */
  MIDIGlobal = 0x02,
  /** System events for hardware control inputs (bit 0 – 3 = input #1 – #4). */
  HardwareCtrlInputEvents = 0x03,
  /** System events for failover, presets, scenes and audio global mute, see {@link SetGroupResetSystemEvents}. */
  SystemEvents = 0x04,
  /** System events for control button inputs (bit 0 – 3 = button #1 – #4). */
  ControlButtonEvents = 0x05,
}

/** Bits of the {@link SetGroupResetSubID.MIDIPreset} sub-ID. */
export enum SetGroupResetMIDIPreset {
  /** Input and output ports are enabled and running status is disabled. */
  EnablePorts = 1 << 0,
  /** All preset port routing is cleared. */
  ClearRouting = 1 << 1,
  /** All input processing is disabled (filters except Active Sense, remapping, CC processors, AMP). */
  DisableInputProcessing = 1 << 2,
  /** All output processing is disabled (filters except Active Sense, remapping, CC processors, AMP). */
  DisableOutputProcessing = 1 << 3,
  /** All AMP parameters are set to default values. */
  ResetAMP = 1 << 4,
  /** All route processing block parameters are set to default values. */
  ResetRouteProcessing = 1 << 5,
}

/** Bits of the {@link SetGroupResetSubID.MIDIGlobal} sub-ID. */
export enum SetGroupResetMIDIGlobal {
  /** All USB host controller information is reset (all reservations cleared). */
  ResetUSBHost = 1 << 0,
  /** All RTP-MIDI session information is reset. */
  ResetRTPMIDI = 1 << 1,
  /** Input and output ports are enabled. */
  EnablePorts = 1 << 2,
  /** All global port routing is cleared. */
  ClearRouting = 1 << 3,
  /** MIDI and USB device port names are set to default values. */
  ResetPortNames = 1 << 4,
}

/** Bits of the {@link SetGroupResetSubID.SystemEvents} sub-ID. */
export enum SetGroupResetSystemEvents {
  /** Clear system events for failover arm/disarm inputs. */
  FailoverArm = 1 << 0,
  /** Clear system events for failover alarm set/clear inputs. */
  FailoverAlarm = 1 << 1,
  /** Clear system events for preset load inputs. */
  PresetLoad = 1 << 2,
  /** Clear system events for scene change inputs. */
  SceneChange = 1 << 3,
  /** Clear system events for audio global mute inputs. */
  AudioGlobalMute = 1 << 4,
}

/**
 * Values of the BulkRequest command. The backup data is always read from
 * non-volatile storage. Arg 1 of all commands is the MIDI port to use for the
 * backup (0 = the port the request was sent on).
 */
export enum BulkRequestCommand {
  /** Backup globals and all presets. */
  BackupAll = 0x01,
  /** Backup all presets. */
  BackupPresetAll = 0x02,
  /** Backup globals. */
  BackupGlobal = 0x03,
  /** Backup one preset. Args: MIDI port, preset. */
  BackupPreset = 0x04,
  /** Backup globals and one preset. Args: MIDI port, preset. */
  BackupGlobalPreset = 0x05,
}

/** Values of the Notification command. */
export enum NotificationCommand {
  /** Register one or more notification classes. Args: {@link NotificationClass} IDs. */
  Register = 0x01,
  /** Unregister one or more notification classes. Args: {@link NotificationClass} IDs. */
  Unregister = 0x02,
}

/** Notification classes (`DeviceInfo:NotificationClassSupport`). */
export enum NotificationClass {
  /** All notification classes supported by the device. */
  NotifyAll = 0x00,
  /** Preset or mixer snapshot changes. */
  NotifyProgramSelector = 0x01,
  /** MIDI port monitor data at regular intervals. */
  NotifyMIDIMeter = 0x02,
  /** Audio channel meter data at regular intervals. */
  NotifyAudioMeter = 0x03,
  /** Audio channel control values and audio global mute changes. */
  NotifyAudioControl = 0x04,
  /** Automation control assignments. */
  NotifyAutomationControlAssign = 0x05,
  /** Failover status and current scene number changes. */
  NotifyFailoverStatus = 0x06,
  /** Hardware control state changes. */
  NotifyHardwareControlState = 0x07,
  /** USB device port connection status changes. */
  NotifyUSBDeviceConnectState = 0x08,
  /** USB host port connection status changes. */
  NotifyUSBHostConnectState = 0x09,
  /** Ethernet port connection status changes. */
  NotifyEthernetConnectState = 0x0a,
  /** Control button state changes. */
  NotifyControlButtonState = 0x0b,
}

/** Values of the MIDIOperation command. */
export enum MIDIOperationCommand {
  /** Send Panic message. */
  PanicSend = 0x01,
  /** Assign the next CC message to an ACA. Args: ACAID (0 = cancel), {@link AutomaticPortRoute}. */
  AudioAutomationControlAssign = 0x02,
  /** Assign the next CC message to a failover control. Args: {@link FailoverAutomationControl}, route. */
  FailoverAutomationControlAssign = 0x03,
  /** Assign the next CC message to sending Panic. Args: 1 (0 = cancel), route. */
  PanicAutomationControlAssign = 0x04,
  /** Assign the next CC message to sending a MIDI-Gob. Args: MIDI-Gob ID (0 = cancel), route. */
  MIDIGobAutomationControlAssign = 0x05,
  /** Assign the next CC message to a hardware control output. Args: HWPortID (0 = cancel), route. */
  HardwareOutputAutomationControlAssign = 0x06,
  /** Send MIDI-Gob. Args: MIDI-Gob ID. */
  MIDIGobSend = 0x07,
  /**
   * Connect a USB host controller port to a MIDI port on a hosted USB-MIDI device.
   * Args: MIDI port ID, USB host controller ID, USBHMIDIID, hosted MIDI port (1 – 16).
   * Use 0 for args 2 – 4 to delete a reservation.
   */
  USBHMIDIReserve = 0x08,
  /** Assign the next CC message to sending a keyboard report group. Args: KybdRptGrpID (0 = cancel), route. */
  KybdRptGrpAutomationControlAssign = 0x09,
  /** Assign the next CC message to the audio global mute. Args: 1 (0 = cancel), route. */
  AudioGlobalMuteAutomationControlAssign = 0x0a,
}

/** Automation controls for failover, used by FailoverAutomationControlAssign. */
export enum FailoverAutomationControl {
  /** Cancel a previous assignment. */
  Cancel = 0x00,
  Arm = 0x01,
  Disarm = 0x02,
  ClearAlarm = 0x03,
}

/**
 * Automatic port route argument of the automation control assignment commands.
 * MIDI inputs are temporarily routed to the Automation Control port until the
 * assignment is made, after which the input that received the CC message stays
 * routed to it.
 */
export enum AutomaticPortRoute {
  /** Do not add the MIDI port to the Automation Control port route. */
  None = 0x00,
  /** Add the MIDI port to the preset route for scene A only. */
  PresetSceneA = 0x01,
  /** Add the MIDI port to the preset route for scene B only. */
  PresetSceneB = 0x02,
  /** Add the MIDI port to the preset route for scenes A and B. */
  PresetSceneAB = 0x03,
  /** Add the MIDI port to the global route. */
  Global = 0x04,
}

/** Values of the DeviceOperation command. */
export enum DeviceOperationCommand {
  /** Send keyboard report group. Args: KybdRptGrpID. */
  KybdRptGrpSend = 0x01,
}

export * from "./builders";
