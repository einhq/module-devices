/**
 * The bridge in a booted EiN with no broker set: the devices EiN asks over the network itself are
 * read all the same, and the status says no broker is heard.
 */

import { assertEquals, assertStringIncludes } from '@std/assert';
import type { DeviceInfo, DriverSummary, HealthCheck } from '@ein/api';
import { createTestContext, PATIENCE_MS } from '@ein/testing';
import type { DevicesStatus } from '@devices/api';

const until = async <T>(what: string, read: () => Promise<T>, check: (value: T) => boolean, timeoutMs = PATIENCE_MS): Promise<T> => {
  const end = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < end) {
    try {
      last = await read();
      if (check(last)) return last;
    } catch {
      // not there yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${what}: still ${JSON.stringify(last)}`);
};

Deno.test({ name: 'without a broker, the devices asked over the network are read', sanitizeResources: false, sanitizeOps: false }, async () => {
  const testCtx = createTestContext({ modules: ['devices'], boot: true, env: { CFG_DEVICES_MQTT_URL: '' } });
  await testCtx.setup();
  const admin = await testCtx.server.createShellClient();
  const server = Deno.serve({ hostname: '127.0.0.1', port: 0, onListen: () => {} }, () => Response.json({ current: { temperature_2m: 4.5 } }));
  try {
    const status = await until('running', () => admin.execJson<DevicesStatus>('devices-status'), (status) => status.running);
    assertEquals([status.configured, status.connected, status.drivers], [false, false, ['network', 'ipp', 'snmp', 'cast', 'dlna', 'browser', 'http', 'rtsp', 'onvif']]);
    const drivers = await admin.execJson<DriverSummary[]>('devices --drivers');
    assertEquals(drivers.filter((driver) => driver.module === 'devices' && driver.running).map((driver) => driver.name), [
      'browser',
      'cast',
      'dlna',
      'http',
      'ipp',
      'network',
      'onvif',
      'rtsp',
      'snmp',
    ]);

    const create = `device-create Weather --driver http --config 'url=http://127.0.0.1:${server.addr.port}/' --config 'read=temperature=current.temperature_2m °C'`;
    const refused = await admin.exec(create);
    assertStringIncludes(refused.error ?? '', 'is not on the public internet; an administrator lets devices be asked there by naming its network in CFG_DEVICES_NETWORKS');
    await admin.execString('device-forget weather && config set CFG_DEVICES_NETWORKS 127.0.0.1 && service restart devices-bridge');
    await until('running', () => admin.execJson<DevicesStatus>('devices-status'), (status) => status.running);
    await admin.execString(create);
    const info = await until('read', () => admin.execJson<DeviceInfo>('device-show weather'), (info) => info.online === true);
    assertEquals(info.endpointList.map((endpoint) => [endpoint.name, endpoint.last?.value]), [['temperature', 4.5]]);

    const checks = await admin.execJson<HealthCheck[]>('devices-status --checks');
    assertEquals(checks.map((check) => check.state), ['ok']);
    assertStringIncludes(checks[0].reason, '1 devices, 1 endpoints; no broker set');
  } finally {
    await server.shutdown();
    admin.close();
    await testCtx.teardown();
  }
});
