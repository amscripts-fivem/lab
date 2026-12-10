import { requestBridge } from "./bridge.ts";
import { inspectNui, interactNui, pairedClient } from "./nui.ts";

type InventoryState = {
  runId: string;
  inventoryId: string;
  playerId: number;
  slots: { slot: number; name: string; count: number; tagged: boolean }[];
};

export async function runInventorySmoke(): Promise<object> {
  const player = await pairedClient();
  const started = await requestBridge<InventoryState>(
    "/v1/scenarios/inventory/start",
    "POST",
    { nonce: player.nonce },
  );
  try {
    if (
      started.playerId !== player.playerId ||
      started.slots[0]?.slot !== 1 ||
      !started.slots[0].tagged
    )
      throw new Error(
        "Temporary inventory fixture was not initialized as expected",
      );
    let visible = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const inspected = await inspectNui(
        "ox_inventory",
        ".inventory-grid-container .inventory-slot",
      );
      if (
        inspected.elements.length >= 2 &&
        inspected.elements[0]?.visible &&
        inspected.elements[1]?.visible
      ) {
        visible = true;
        break;
      }
      await Bun.sleep(200);
    }
    if (!visible)
      throw new Error("Temporary inventory did not become visible in NUI");
    await interactNui({
      resource: "ox_inventory",
      action: "drag",
      selector: ".inventory-grid-container .inventory-slot:nth-child(1)",
      toSelector: ".inventory-grid-container .inventory-slot:nth-child(2)",
    });
    let after: InventoryState | undefined;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      after = await requestBridge<InventoryState>(
        `/v1/scenarios/inventory/${started.runId}/inspect`,
      );
      if (
        after.slots.some(
          (slot) =>
            slot.slot === 2 &&
            slot.tagged &&
            slot.name === started.slots[0]?.name,
        )
      )
        break;
      await Bun.sleep(250);
    }
    if (
      !after?.slots.some(
        (slot) =>
          slot.slot === 2 &&
          slot.tagged &&
          slot.name === started.slots[0]?.name,
      )
    )
      throw new Error(
        "NUI drag did not move the fixture item to slot 2 on FXServer",
      );
    return {
      passed: true,
      runId: started.runId,
      playerId: player.playerId,
      resource: "ox_inventory",
      before: started.slots,
      after: after.slots,
    };
  } finally {
    await requestBridge(
      `/v1/scenarios/inventory/${started.runId}/cleanup`,
      "POST",
    );
  }
}
