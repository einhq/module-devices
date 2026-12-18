/**
 * The writer of what the sources say: a control of lines, what a screen is to show, keeps its latest
 * entry alone, and its last write only while the device shows something or for a minute after it.
 */

import { assertEquals } from '@std/assert';
import type { Command, ModuleDevices } from '@ein/client';
import type { EndpointAttrs } from '@ein/api';
import { DeviceWriter, LINES_RETENTION } from '../lib/drivers.ts';

/** Node attrs by path, and the endpoint attrs the writer gave, as a stand-in VFS and devices record them. */
const stand = () => {
  const attrs = new Map<string, Record<string, unknown>>();
  const endpoints = new Map<string, EndpointAttrs>();
  const cmd = {
    access: { uid: 0, gid: 0, gids: [0] },
    sys: {
      vfs: {
        get: (_access: unknown, path: string) => {
          const found = attrs.get(path);
          return found ? Promise.resolve({ attrs: found }) : Promise.reject(new Error(`${path}: not found`));
        },
        update: (_access: unknown, path: string, { attrs: patch }: { attrs: Record<string, unknown> }) => {
          const next = { ...attrs.get(path) };
          for (const [name, value] of Object.entries(patch)) {
            if (value === null) delete next[name];
            else next[name] = value;
          }
          attrs.set(path, next);
          return Promise.resolve();
        },
      },
    },
  } as unknown as Command;
  const devices = {
    ensureDevice: (_access: unknown, device: string, given: Record<string, unknown>) => {
      attrs.set(`/dev/${device}`, { ...attrs.get(`/dev/${device}`), ...given });
      return Promise.resolve();
    },
    ensureEndpoint: (_access: unknown, device: string, endpoint: string, _type: string, given: EndpointAttrs) => {
      endpoints.set(`${device}/${endpoint}`, { ...endpoints.get(`${device}/${endpoint}`), ...given });
      attrs.set(`/dev/${device}/${endpoint}`, { ...attrs.get(`/dev/${device}/${endpoint}`), ...given });
      return Promise.resolve();
    },
    append: () => Promise.resolve(true),
    online: () => Promise.resolve(),
  } as unknown as ModuleDevices;
  const writer = new DeviceWriter({ cmd, devices, retention: '365 day', minInterval: 0, log: () => {} });
  return { attrs, endpoints, writer };
};

const tv = { kind: 'device' as const, device: 'hall-tv', label: 'Hall TV' };
const show = { kind: 'entity' as const, device: 'hall-tv', entity: 'show', label: 'show', entityKind: 'text' as const, lines: true as const, settable: true, supported: true };
const volume = { ...show, entity: 'volume', entityKind: 'number' as const, lines: undefined };
const state = (entity: string, value: string | null) => ({ kind: 'state' as const, device: 'hall-tv', entity, value, retained: false });

Deno.test('a control of lines keeps its latest entry alone; another endpoint the history it is given', async () => {
  const { endpoints, writer } = stand();
  await writer.apply(tv, 'cast');
  await writer.apply(show, 'cast');
  await writer.apply(volume, 'cast');
  assertEquals(endpoints.get('hall-tv/show')?.retention, LINES_RETENTION);
  assertEquals(endpoints.get('hall-tv/volume')?.retention, '365 day');
  // One made before keeps what it was given, but a control of lines is brought to its latest entry.
  endpoints.clear();
  await writer.apply(show, 'cast');
  assertEquals(endpoints.get('hall-tv/show')?.retention, LINES_RETENTION);
});

Deno.test('a control of lines loses a last write a minute old while its device shows nothing', async () => {
  const { attrs, writer } = stand();
  await writer.apply(tv, 'cast');
  await writer.apply(show, 'cast');
  await writer.apply(volume, 'cast');
  const path = '/dev/hall-tv/show';
  const request = (secondsAgo: number) => ({ value: '/albums/Summer/a.jpg', at: new Date(Date.now() - secondsAgo * 1000).toISOString(), by: 'anna' });

  // Just written, it is on its way: kept.
  attrs.set(path, { ...attrs.get(path), requested: request(5) });
  await writer.apply(state('show', null), 'cast');
  assertEquals(attrs.get(path)?.requested !== undefined, true);
  // Shown, kept however old.
  attrs.set(path, { ...attrs.get(path), requested: request(600) });
  await writer.apply(state('show', '/albums/Summer/a.jpg'), 'cast');
  assertEquals(attrs.get(path)?.requested !== undefined, true);
  // Shown no longer, and older than a minute: gone.
  await writer.apply(state('show', null), 'cast');
  assertEquals(attrs.get(path)?.requested, undefined);

  // Any other control keeps its last write.
  const level = '/dev/hall-tv/volume';
  attrs.set(level, { ...attrs.get(level), requested: { value: 30, at: request(600).at, by: 'anna' } });
  await writer.apply(state('volume', null), 'cast');
  assertEquals(attrs.get(level)?.requested !== undefined, true);
});
