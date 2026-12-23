import { assertEquals } from '@std/assert';
import { deviceProblem } from '../ui/cards/problem.ts';

Deno.test('a card says a refused device in words, without the node id', () => {
  const refused = new Error("device-show: Access denied for operation 'r' on node: 01ARZ3NDEKTSV4RRFFQ69G5FAV");
  assertEquals(deviceProblem(refused), 'Whoever looks at this dashboard may not read this device.');
});

Deno.test('a card says any other problem as it came', () => {
  assertEquals(deviceProblem(new Error('device-show: no such device: lamp')), 'device-show: no such device: lamp');
});
