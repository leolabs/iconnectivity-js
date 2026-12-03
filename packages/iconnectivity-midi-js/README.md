# iConnectivity JS

[View the Live Demo](https://icjs.leolabs.org) |
[NPM](https://npmjs.com/package/iconnectivity-midi-js)

This library allows you to communicate with newer
[iConnectivity](https://iconnectivity.com) devices using JS and the
[Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API).

The library implements the complete protocol described in the
[Common System Exclusive Commands TNG](https://www.iconnectivity.com/user-guides#sysex-tng)
reference (revision 5): every message class, data class, data block, argument,
parameter, parameter block and command can be built and parsed. On top of that,
it offers helper functions for common tasks and all commands.

## Getting Started

If you want to check out a demo project, head over to the [demo](packages/demo)
package.

The easiest way to get started is using the `DeviceManager`. Here's an example:

```ts
import {
  DeviceManager,
  getDeviceName,
  getFailoverInfo,
} from "iconnectivity-midi-js";

const example = async () => {
  // Request access to MIDI devices.
  // It's important to request SysEx access as well.
  const midiAccess = await navigator.requestMIDIAccess({ sysex: true });

  // Initialize the device manager.
  // This will automatically trigger a search for devices.
  const manager = new DeviceManager(midiAccess);

  // Wait for the first device(s) to be found.
  const devices = await manager.waitForDevices();

  // At this point, we can be sure that at least one device was found.
  const device = devices[0];

  // Log some information about the device and its state.
  console.log({
    input: device.input.name,
    output: device.output.name,
    name: await getDeviceName({ device }),
  });

  // If the device is a PlayAUDIO1U,
  // we can get the current failover state.
  const failoverState = await getFailoverInfo({ device });
  console.log({ failoverState });
};

example();
```

## API Usage

You can use wrapper functions for common tasks. For example, to fetch the
current failover state:

```ts
import { Connection, getFailoverInfo } from "iconnectivity-midi-js";

// The device passed to this function could be
// one of the devices found by the DeviceManager.
const state = await getFailoverInfo({ device });
```

The `device` property doesn't necessarily need to be a device that the
`DeviceManager` outputs. You could also set it to a custom `Connection` object:

```ts
import { Connection, getFailoverInfo } from "iconnectivity-midi-js";

const access = await navigator.requestMIDIAccess({ sysex: true });

// Get the first available MIDI input and output.
const input = access.inputs.values()[0];
const output = access.outputs.values()[0];

// We now send the request to the first MIDI output
// and listen to a response on the first MIDI input.
const state = await getFailoverInfo({
  device: new Connection(input, output),
});
```

### Reading and Writing Parameters

Every parameter of the reference can be read with `getParmVal` and written with
`setParmVal`. Structured values (parameter blocks) can be decoded and encoded
with the `decode*` and `encode*` functions:

```ts
import {
  ArgVal,
  ArgValId,
  AudioChannelInfo,
  DataClassType,
  ParmList,
  ParmVal,
  decodeAudioControlValues,
  encodeAudioControlValues,
  getParmVal,
  setParmVal,
} from "iconnectivity-midi-js";

const args = new ArgVal([
  { id: ArgValId.AudioPortID, value: 3 },
  { id: ArgValId.AudioChannelNumberDST, value: 1 },
]);

// Read the controls (mute, volume, pan, ...) of audio port 3, channel 1
const res = await getParmVal({
  device,
  dataType: DataClassType.AudioChannelInfo,
  parmList: new ParmList([AudioChannelInfo.ChannelControlValueDST]),
  argVal: args,
});
const controls = decodeAudioControlValues(
  res.getValue(AudioChannelInfo.ChannelControlValueDST) ?? []
);
console.log(controls); // { mute: false, volume: -6, pan: 0, ... }

// Mute the channel
await setParmVal({
  device,
  dataType: DataClassType.AudioChannelInfo,
  argVal: args,
  parmVal: new ParmVal([
    {
      id: AudioChannelInfo.ChannelControlValueDST,
      data: encodeAudioControlValues({ mute: true }),
    },
  ]),
});
```

Replies can contain several ArgVal blocks (e.g. one per audio channel). Use
`res.groups` to get every ParmVal block along with the arguments that apply to
it.

### Commands

Every command can be built with the builders in `commands` and executed using
`executeCommands`. Some commands also have their own helper function:

```ts
import {
  executeCommands,
  loadPreset,
  rebootDevice,
  saveGlobal,
  sendPanic,
} from "iconnectivity-midi-js";

await executeCommands({ device, commands: [saveGlobal(), loadPreset(0, 2)] });
await sendPanic({ device });
await rebootDevice({ device });
```

### Notifications

Register for automatic updates instead of polling the device. The library keeps
the registration alive by pinging the device regularly:

```ts
import {
  AudioInfo,
  NotificationClass,
  subscribeNotifications,
} from "iconnectivity-midi-js";

const subscription = await subscribeNotifications({
  device,
  classes: [NotificationClass.NotifyAudioControl],
  onNotification: (notification) => {
    const mute = notification.getValue(AudioInfo.AudioGlobalMute);
    console.log("Global mute changed:", mute);
  },
});

// Later
await subscription.unsubscribe();
```

### Backup and Restore

```ts
import { BulkRequestCommand, backup, restore } from "iconnectivity-midi-js";

const messages = await backup({
  device,
  command: BulkRequestCommand.BackupAll,
});
// Store `messages` somewhere, then send them back to the device:
await restore({ device, messages });
```

### Sending Raw Messages

You can also build any message yourself and parse the response using the
`sendMessage` function:

```ts
import {
  DataClassType,
  DeviceInfo,
  GetParmVal,
  getResponseBody,
  MessageOptions,
  ParmList,
  RetParmVal,
  sendMessage,
} from "iconnectivity-midi-js";

/** Returns the number of MIDI ports the given device offers. */
const getPortCounts = async (options: MessageOptions) => {
  const result = await sendMessage({
    ...options,
    message: new GetParmVal(DataClassType.DeviceInfo, [
      new ParmList([
        DeviceInfo.DINInPortCount,
        DeviceInfo.DINOutPortCount,
        DeviceInfo.USBDPortCount,
        DeviceInfo.USBHPortCount,
        DeviceInfo.EthPortCount,
        DeviceInfo.CtrlPortCount,
      ]),
    ]),
  });

  const values = RetParmVal.fromData(getResponseBody(result));
  const get = (id: DeviceInfo) => values.getValue(id)?.[0];

  return {
    midiIn: get(DeviceInfo.DINInPortCount),
    midiOut: get(DeviceInfo.DINOutPortCount),
    usbDevice: get(DeviceInfo.USBDPortCount),
    usbHost: get(DeviceInfo.USBHPortCount),
    ethernet: get(DeviceInfo.EthPortCount),
    control: get(DeviceInfo.CtrlPortCount),
  };
};

console.log("Port count:", await getPortCounts({ device }));
```

## Hardware Tests

Besides the regular unit tests (`yarn test`), the library has a test suite that
runs against a real device connected via USB. It uses
[JZZ](https://www.npmjs.com/package/jzz) to access MIDI devices from Node.js.

```sh
cd packages/iconnectivity-midi-js
yarn test:hardware
```

The suite discovers the device, reads every parameter of every data class and
decodes all structured values, checks the helper functions, notifications, a
backup of the global settings and error handling, and writes a few values. All
writes go to RAM only (the shadow area if the device has one, so the active
configuration isn't changed) and every value is restored afterwards. Nothing is
saved to the device's flash memory, and the device is never rebooted.

| Environment variable         | Description                                                         |
| ---------------------------- | ------------------------------------------------------------------- |
| `ICONNECTIVITY_PRODUCT`      | Only test this product, e.g. `PlayAUDIO1U`                          |
| `ICONNECTIVITY_SERIAL`       | Only test the device with this serial number, e.g. `00 00 00 03 47` |
| `ICONNECTIVITY_ALLOW_WRITES` | Set to `0` to skip all tests that write to the device               |

## Supported Devices

- MioXL
- MioXM
- MioXC
- PlayAUDIO1U
- PlayAUDIO2U
- PlayAUDIO2D

Upgrading from 1.x? See the [changelog](CHANGELOG.md) for breaking changes.
