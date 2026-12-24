// tests/ble-uart.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { NORDIC_UART, JDY23_UART, BLE_OPTIONAL_SERVICES, openBleUart } from "../app/ble-uart.js";

const notFound = () => Object.assign(new Error("No such service"), { name: "NotFoundError" });
/** Fake BluetoothRemoteGATTServer: { [serviceId]: { [charId]: characteristic } }. */
function fakeServer(services) {
  return {
    async getPrimaryService(id) {
      const chars = services[id];
      if (!chars) throw notFound();
      return {
        async getCharacteristic(c) {
          if (!chars[c]) throw notFound();
          return chars[c];
        },
      };
    },
  };
}

test("Nordic UART: separate rx and tx", async () => {
  const rx = { id: "rx" }, tx = { id: "tx" };
  const link = await openBleUart(fakeServer({ [NORDIC_UART.service]: { [NORDIC_UART.rx]: rx, [NORDIC_UART.tx]: tx } }));
  assert.equal(link.kind, "nordic");
  assert.equal(link.rx, rx);
  assert.equal(link.tx, tx);
});

test("NyBoard JDY-23: one characteristic both ways", async () => {
  const ch = { id: "ffe1" };
  const link = await openBleUart(fakeServer({ [JDY23_UART.service]: { [JDY23_UART.char]: ch } }));
  assert.equal(link.kind, "jdy23");
  assert.equal(link.rx, ch);
  assert.equal(link.tx, ch);
});

test("Nordic wins when a device offers both", async () => {
  const link = await openBleUart(fakeServer({
    [NORDIC_UART.service]: { [NORDIC_UART.rx]: {}, [NORDIC_UART.tx]: {} },
    [JDY23_UART.service]: { [JDY23_UART.char]: {} },
  }));
  assert.equal(link.kind, "nordic");
});

test("no UART service rejects with NotFoundError", async () => {
  await assert.rejects(openBleUart(fakeServer({})), { name: "NotFoundError" });
});

test("an error other than NotFoundError is not hidden by the fallback", async () => {
  const server = { async getPrimaryService() { throw Object.assign(new Error("GATT down"), { name: "NetworkError" }); } };
  await assert.rejects(openBleUart(server), { name: "NetworkError" });
});

test("requestDevice may open both services", () => {
  assert.deepEqual(BLE_OPTIONAL_SERVICES, [NORDIC_UART.service, JDY23_UART.service]);
});
