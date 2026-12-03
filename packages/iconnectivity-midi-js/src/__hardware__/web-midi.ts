/* eslint-disable @typescript-eslint/no-var-requires */

// Node has no Web MIDI API. JZZ provides one, but its ports only support the
// `onmidimessage` / `onstatechange` properties, not `addEventListener`, which
// the library uses. This adapter adds event listener support on top of JZZ.

type Listener = (event: any) => void;

/**
 * Wraps a JZZ object, adding addEventListener/removeEventListener on top of
 * its `on<type>` properties. Other members are forwarded to the wrapped object.
 */
const withEventListeners = <T extends object>(
  target: any,
  types: string[],
  members: string[]
): T => {
  const listeners = new Map<string, Set<Listener>>(
    types.map((type) => [type, new Set()])
  );

  // Installed lazily, because setting `onmidimessage` opens a JZZ input port
  const install = (type: string) => {
    if (!target[`on${type}`]) {
      target[`on${type}`] = (event: any) => {
        listeners.get(type)?.forEach((listener) => listener(event));
      };
    }
  };

  const wrapper: any = {
    addEventListener: (type: string, listener: Listener) => {
      install(type);
      listeners.get(type)?.add(listener);
    },
    removeEventListener: (type: string, listener: Listener) => {
      listeners.get(type)?.delete(listener);
    },
  };

  for (const member of members) {
    Object.defineProperty(wrapper, member, {
      get: () => {
        const value = target[member];
        return typeof value === "function" ? value.bind(target) : value;
      },
      enumerable: true,
    });
  }

  return wrapper as T;
};

const PORT_MEMBERS = [
  "id",
  "name",
  "manufacturer",
  "version",
  "type",
  "state",
  "connection",
  "open",
  "close",
];

export interface NodeMIDIAccess {
  access: MIDIAccess;
  /** Closes all MIDI ports so the process can exit. */
  close: () => Promise<void>;
}

/** Requests MIDI access with SysEx support using JZZ. */
export const requestNodeMIDIAccess = async (): Promise<NodeMIDIAccess> => {
  const JZZ = require("jzz");
  const raw = await JZZ.requestMIDIAccess({ sysex: true });

  if (!raw.sysexEnabled) {
    throw new Error("SysEx access was not granted");
  }

  const wrap = (ports: Map<string, any>, types: string[], members: string[]) =>
    new Map(
      [...ports.entries()].map(([id, port]) => [
        id,
        withEventListeners<any>(port, types, members),
      ])
    );

  const inputs = wrap(raw.inputs, ["midimessage", "statechange"], PORT_MEMBERS);
  const outputs = wrap(raw.outputs, ["statechange"], [...PORT_MEMBERS, "send"]);

  const access = withEventListeners<any>(
    raw,
    ["statechange"],
    ["sysexEnabled"]
  );
  Object.defineProperty(access, "inputs", { value: inputs });
  Object.defineProperty(access, "outputs", { value: outputs });

  return {
    access: access as MIDIAccess,
    close: async () => {
      for (const port of [...inputs.values(), ...outputs.values()]) {
        try {
          await port.close();
        } catch (_) {
          // ignore ports that are already closed
        }
      }
      JZZ().close();
    },
  };
};
