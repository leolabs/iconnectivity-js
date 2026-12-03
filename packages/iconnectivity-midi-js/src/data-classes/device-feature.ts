/**
 * This data class contains parameters related to optional device features:
 * presets & scenes, automatic failover, system events, keyboard reports
 * and control buttons.
 */
export enum DeviceFeature {
  /**
   * Currently loaded preset number (1 – N) (1 byte). This is a read-only
   * parameter that cannot be used to change presets; use the SaveLoadInit
   * commands to change presets. Maximum value is given by
   * `DeviceInfo:PresetMax`.
   */
  PresetNumber = 0x01,
  /**
   * Preset name (7-bit ASCII string). Maximum length is given by
   * `DeviceInfo:PresetNameMax`. Can be used to read/write the currently loaded
   * preset name in the working area or the shadow area. Can also be used to
   * read (but not write) preset names from non-volatile storage.
   *
   * When reading/writing the preset name in the working area `ArgID:Area` can be
   * used but is not required. When reading/writing the preset name in the shadow
   * area `ArgID:Area` is required. In both cases, `ArgID:PresetID` must not be used.
   *
   * When reading the preset name from non-volatile storage `ArgID:Area` can be
   * used but will be ignored. However, `ArgID:PresetID` is required.
   *
   * When reading the preset name, setting `ArgID:PresetID` to 0, or to the value of
   * the currently loaded preset, will return the preset name from RAM (which may
   * not be the same as is stored in non-volatile storage). Otherwise, the preset
   * name from non-volatile storage is returned.
   */
  PresetName = 0x02,
  /**
   * Currently loaded preset user data. Free field for storing user data (all bytes
   * must be in the range 0x00 – 0x7F).
   * ```plain
   * Bytes 1: index (i.e. starting address)
   * Bytes 2 – N: user data
   * ```
   * The first byte is an index into the user data field (i.e. the starting address).
   * The remaining bytes are the user data. RetParmVal will always return the
   * entire user data field (index is always 0, user data is always
   * PresetUserDataMax bytes in length). SetParmVal can use a non-zero value
   * for the offset byte and can write just a portion of the user data field. Maximum
   * length is given by `DeviceInfo:PresetUserDataMax`.
   */
  PresetUserData = 0x03,
  /**
   * Currently active scene number (1 – N) (1 byte). This parameter can be used
   * to change the active scene in the currently loaded preset. Maximum value is
   * given by `DeviceInfo:SceneMax`.
   */
  SceneNumber = 0x04,
  /**
   * Failover system arm status (1 byte), see {@link FailoverArmStatus}. Set to 1 to
   * enable the failover system. Set to 0 to disable the failover system. Set to 2 to
   * toggle the failover system arm state (arm to disarm, or disarm to arm). Arming
   * the failover system will clear the alarm status (see FailoverAlarmStatus).
   * - 0 = failover system is not armed (read/write)
   * - 1 = failover system is armed (read/write)
   * - 2 = toggle failover arm/disarm state (write only)
   */
  FailoverArmStatus = 0x10,
  /**
   * Failover system alarm status (1 byte). Alarm is set if the failover system has
   * detected a failure in the master computer and has switched to the backup
   * computer. Write 0 to clear the alarm status. Alarm cannot be set by writing 1.
   * - 0 = alarm is off (no failure on master detected) (read/write)
   * - 1 = alarm is on (failure on master detected) (read only)
   */
  FailoverAlarmStatus = 0x11,
  /**
   * State of USB device ports (4 bytes):
   * - Byte 1: USB device port #1 audio status.
   * - Byte 2: USB device port #1 MIDI status.
   * - Byte 3: USB device port #2 audio status.
   * - Byte 4: USB device port #2 MIDI status.
   *
   * Read-only. Each byte will be one of the following values ({@link USBPortStatus}):
   * - 0 = Host is not connected or is not sending any USB data.
   * - 1 = Host has enumerated the device and is sending USB start of frame.
   * - 2 = Host is sending data to USB audio endpoint or MIDI OUT endpoint.
   * - 3 = Host is sending non-zero data to the specified audio channel or sending any valid MIDI data to the specified MIDI port.
   */
  FailoverUSBPortStatus = 0x12,
  /**
   * Failover system operating mode (1 byte), see {@link FailoverOpMode}:
   *
   * 1 = Single master mode. The master uses USB port #1 for audio/MIDI data
   * and failover trigger information. The backup uses USB port #2 for audio/MIDI
   * data only. When failure occurs on USB port #1 the backup on USB port #2
   * becomes active. Switching back to the master computer (manually or
   * automatically) occurs once the master computer returns to normal operating
   * state.
   *
   * 2 = Dual master mode. The master and backup alternate between USB #1
   * and USB port #2. Both USB ports are used for audio/MIDI data and failover
   * trigger information. When failure occurs on USB port #1, the backup on USB
   * port #2 becomes the new master and USB port #1 becomes the new backup.
   */
  FailoverOpMode = 0x13,
  /**
   * Failover system configuration flags (1 byte), see {@link FailoverConfigFlags}:
   * - bits 7 - 6: reserved (always 0).
   * - bit 5: set if failover system should flag USB port status (for any USB port)
   *   not meeting the trigger level as an error.
   * - bit 4: set if failover system should monitor audio tone channel to detect signal
   *   overflow (i.e. white noise that can occur when using bad USB cables).
   * - bit 3: set if failover system should send MIDI panic when
   *   changing scenes.
   * - bit 2: set if failover system should clear the alarm status when arming the
   *   system.
   * - bit 1: set if the failover system should select scene A when automatically
   *   arming itself (only used if bit 0 is also set and FailoverOpMode = 1).
   * - bit 0: set if the failover system should automatically arm itself when the
   *   master computer is stable.
   */
  FailoverConfigFlags = 0x14,
  /**
   * Trigger mode for switching from master to backup (1 byte), see {@link FailoverTriggerMode}:
   * - 1: audio only, master is stable if audio meets the failover trigger.
   * - 2: MIDI only, master is stable if MIDI meets the failover trigger.
   * - 3: audio or MIDI, master is stable if either audio or MIDI meets the failover
   *   trigger.
   * - 4: audio and MIDI, master is stable only if both audio and MIDI meet the
   *   failover trigger.
   */
  FailoverTriggerMode = 0x15,
  /** Failover trigger parameter block for audio, see `decodeFailoverTrigger`. */
  FailoverAudioTrigger = 0x16,
  /** Failover trigger parameter block for MIDI, see `decodeFailoverTrigger`. */
  FailoverMIDITrigger = 0x17,
  /**
   * Maximum level allowed for audio tone channel. Values greater than this will
   * trigger the failover system to automatically mute all line outputs if bit 4 is set
   * in FailoverConfigFlags. Parameter value is in dB using 8.8 format (16-bit
   * value encoded in 3 bytes, 16x3 format). Maximum value is 0 dB (0x0000),
   * minimum value is -64 dB (0xC000) with 0.5 dB (0x0080) resolution.
   */
  FailoverToneVolumeMax = 0x18,
  /**
   * Failover audio tone channel flags (1 byte), read-only, see {@link FailoverToneFlags}:
   * - bits 7 - 2: reserved (always 0).
   * - bit 1: set if level of audio tone channel on USB port #2 is currently greater
   *   than the value set with FailoverToneVolumeMax.
   * - bit 0: set if level of audio tone channel on USB port #1 is currently greater
   *   than the value set with FailoverToneVolumeMax.
   */
  FailoverToneFlags = 0x19,
  /**
   * System event parameter block (see `decodeSystemEvent`) for hardware control input going to active state.
   * This parameter requires the HWPortID ArgID to specify the hardware control port
   * and the SceneID ArgID to specify the scene.
   */
  SysEvntHardwareCtrlInputActive = 0x20,
  /**
   * System event parameter block (see `decodeSystemEvent`) for hardware control input going to inactive
   * state. This parameter requires the HWPortID ArgID to specify the
   * hardware control port and the SceneID ArgID to specify the scene.
   */
  SysEvntHardwareCtrlInputInactive = 0x21,
  /**
   * System event parameter block (see `decodeSystemEvent`) for failover system going to arm state.
   * This parameter requires the SceneID ArgID to specify the scene.
   */
  SysEvntFailoverArm = 0x22,
  /**
   * System event parameter block (see `decodeSystemEvent`) for failover system going to disarm state.
   * This parameter requires the SceneID ArgID to specify the scene.
   */
  SysEvntFailoverDisarm = 0x23,
  /**
   * System event parameter block (see `decodeSystemEvent`) for failover alarm going to set state.
   * This parameter requires the SceneID ArgID to specify the scene.
   */
  SysEvntFailoverAlarmSet = 0x24,
  /**
   * System event parameter block (see `decodeSystemEvent`) for failover alarm going to clear state.
   * This parameter requires the SceneID ArgID to specify the scene.
   */
  SysEvntFailoverAlarmClear = 0x25,
  /** System event parameter block (see `decodeSystemEvent`) for preset being loaded. */
  SysEvntPresetLoad = 0x26,
  /**
   * System event parameter block (see `decodeSystemEvent`) for scene being made active.
   * This parameter requires the SceneID ArgID to specify the scene.
   */
  SysEvntSceneActive = 0x27,
  /**
   * System event parameter block (see `decodeSystemEvent`) for control button going
   * to inactive state. This parameter requires the ControlButtonID ArgID to specify
   * the control button and the SceneID ArgID to specify the scene.
   */
  SysEvntControlButtonInactive = 0x28,
  /**
   * System event parameter block (see `decodeSystemEvent`) for control button going
   * to single-click state. This parameter requires the ControlButtonID ArgID to
   * specify the control button and the SceneID ArgID to specify the scene.
   */
  SysEvntControlButtonSglClick = 0x29,
  /**
   * System event parameter block (see `decodeSystemEvent`) for control button going
   * to double-click state. This parameter requires the ControlButtonID ArgID to
   * specify the control button and the SceneID ArgID to specify the scene.
   */
  SysEvntControlButtonDblClick = 0x2a,
  /**
   * System event parameter block (see `decodeSystemEvent`) for audio global mute
   * going to active/on state. This parameter requires the SceneID ArgID to specify
   * the scene.
   */
  SysEvntAudioGlobalMuteActive = 0x2b,
  /**
   * System event parameter block (see `decodeSystemEvent`) for audio global mute
   * going to inactive/off state. This parameter requires the SceneID ArgID to
   * specify the scene.
   */
  SysEvntAudioGlobalMuteInactive = 0x2c,
  /**
   * Name to use for keyboard report group (7-bit ASCII string). Maximum length is
   * given by `DeviceInfo:KybdRptGrpNameMax`. Requires the KybdRptGrpID ArgID.
   */
  KRGName = 0x30,
  /**
   * Keyboard report group data, see `decodeKeyboardReportGroup`.
   * Requires the KybdRptGrpID ArgID.
   */
  KRGData = 0x31,
  /**
   * Pointer to next keyboard report group in linked list (1 –
   * `DeviceInfo:KybdRptGrpMax`) (1 byte). Use 0 if not using links.
   * Requires the KybdRptGrpID ArgID.
   */
  KRGNext = 0x32,
  /**
   * Control button configuration flags (1 byte), see {@link ControlButtonConfigFlags}
   * and `decodeControlButtonConfig`. Requires the ControlButtonID ArgID.
   * ```plain
   * bits 7 – 6: reserved (always 0)
   * bits 5 – 4: control button state when preset is loaded (only used if mode is
   *             latching, always inactive when mode is momentary)
   *   0 = inactive state
   *   1 = single-click state
   *   2 = double-click state
   *   3 = no change
   * bit 3: set if mode is momentary, clear if mode is latching
   * bit 2: set if double-click state is exclusive to single-click state, clear if
   *        double-click state is inclusive with single-click state
   * bit 1: set if double-click is enabled, clear if only single-click is enabled
   * bit 0: set if control button is enabled, clear if control button is disabled
   * ```
   */
  ControlButtonConfigFlags = 0x35,
  /**
   * Control button colour flags, 2 bytes for each state (6 bytes total), see
   * `decodeControlButtonColours`. Bytes 1-2 are for inactive state, bytes 3-4 are
   * for single-click state, bytes 5-6 are for double-click state. The
   * `DeviceInfo:ControlButtonColourSupportFlags` parameter specifies which
   * colours are supported. Requires the ControlButtonID ArgID.
   */
  ControlButtonColourFlags = 0x36,
  /**
   * Control button state (1 byte), see {@link ControlButtonState}. Read this
   * parameter to get the current state of the control button. Write this parameter
   * to set the current state of the control button (equivalent to tapping the
   * control button). Requires the ControlButtonID ArgID.
   */
  ControlButtonState = 0x37,
}

/** Values of `DeviceFeature:FailoverArmStatus`. */
export enum FailoverArmStatus {
  /** Failover system is not armed (read/write). */
  NotArmed = 0,
  /** Failover system is armed (read/write). */
  Armed = 1,
  /** Toggle failover arm/disarm state (write only). */
  Toggle = 2,
}

/** Values of each byte of `DeviceFeature:FailoverUSBPortStatus`. */
export enum USBPortStatus {
  /** Host is not connected or is not sending any USB data. */
  NotConnected = 0x00,
  /** Host has enumerated the device and is sending USB start of frame (SOF). */
  Connected = 0x01,
  /** Host is sending data to the USB audio endpoint or MIDI OUT endpoint. */
  SendingData = 0x02,
  /**
   * Host is sending non-zero data to the specified audio channel or sending
   * any valid MIDI data to the specified MIDI port.
   */
  SendingNonZeroData = 0x03,
}

/** Values of `DeviceFeature:FailoverOpMode`. */
export enum FailoverOpMode {
  /** The master uses USB port #1, the backup uses USB port #2. */
  SingleMaster = 1,
  /** The master and backup alternate between USB port #1 and USB port #2. */
  DualMaster = 2,
}

/** Bit flags of `DeviceFeature:FailoverConfigFlags`. */
export enum FailoverConfigFlags {
  /** Automatically arm the failover system when the master computer is stable. */
  AutoArm = 1 << 0,
  /** Select scene A when automatically arming (only with AutoArm and single master mode). */
  AutoArmSelectSceneA = 1 << 1,
  /** Clear the alarm status when arming the system. */
  ClearAlarmOnArm = 1 << 2,
  /** Send MIDI panic when changing scenes. */
  PanicOnSceneChange = 1 << 3,
  /** Monitor the audio tone channel to detect signal overflow (e.g. bad USB cables). */
  MonitorToneOverflow = 1 << 4,
  /** Flag USB port status (for any USB port) not meeting the trigger level as an error. */
  FlagUSBPortStatusError = 1 << 5,
}

/** Values of `DeviceFeature:FailoverTriggerMode`. */
export enum FailoverTriggerMode {
  /** Master is stable if audio meets the failover trigger. */
  AudioOnly = 1,
  /** Master is stable if MIDI meets the failover trigger. */
  MIDIOnly = 2,
  /** Master is stable if either audio or MIDI meets the failover trigger. */
  AudioOrMIDI = 3,
  /** Master is stable only if both audio and MIDI meet the failover trigger. */
  AudioAndMIDI = 4,
}

/** Bit flags of `DeviceFeature:FailoverToneFlags`. */
export enum FailoverToneFlags {
  /** Level of the audio tone channel on USB port #1 is greater than FailoverToneVolumeMax. */
  USBPort1Overflow = 1 << 0,
  /** Level of the audio tone channel on USB port #2 is greater than FailoverToneVolumeMax. */
  USBPort2Overflow = 1 << 1,
}

/** Bit flags of `DeviceFeature:ControlButtonConfigFlags` (bits 5 – 4 are a 2-bit value). */
export enum ControlButtonConfigFlags {
  /** Control button is enabled. */
  Enabled = 1 << 0,
  /** Double-click is enabled (otherwise only single-click). */
  DoubleClick = 1 << 1,
  /** Double-click state is exclusive to single-click state (otherwise inclusive). */
  DoubleClickExclusive = 1 << 2,
  /** Mode is momentary (otherwise latching). */
  Momentary = 1 << 3,
}

/** Values of `DeviceFeature:ControlButtonState`. */
export enum ControlButtonState {
  Inactive = 0,
  SingleClick = 1,
  DoubleClick = 2,
}
