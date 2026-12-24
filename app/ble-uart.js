// app/ble-uart.js
// BLE serial links Petoi boards use. Pure: takes a GATT server, no DOM.
// Same order as PetoiWebCoding connectBleSerial: Nordic UART first, then JDY-23.

/** ESP32 boards (Quaddle, Nybble Q, Bittle X). */
export const NORDIC_UART = {
  service: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
  rx: "6e400002-b5a3-f393-e0a9-e50e24dcca9e", // app → robot
  tx: "6e400003-b5a3-f393-e0a9-e50e24dcca9e", // robot → app (notify)
};

/** NyBoard Bluetooth dongle (JDY-23, HM-10 style): one characteristic both ways. */
export const JDY23_UART = { service: 0xffe0, char: 0xffe1 };

export const BLE_OPTIONAL_SERVICES = [NORDIC_UART.service, JDY23_UART.service];

/** Connected GATT server → { kind: "nordic" | "jdy23", rx, tx }. */
export async function openBleUart(server) {
  const nordic = await server.getPrimaryService(NORDIC_UART.service).catch((e) => {
    if (e && e.name === "NotFoundError") return null;
    throw e;
  });
  if (nordic) {
    return {
      kind: "nordic",
      rx: await nordic.getCharacteristic(NORDIC_UART.rx),
      tx: await nordic.getCharacteristic(NORDIC_UART.tx),
    };
  }
  const jdy = await server.getPrimaryService(JDY23_UART.service);
  const ch = await jdy.getCharacteristic(JDY23_UART.char);
  return { kind: "jdy23", rx: ch, tx: ch };
}
