import { expect, it } from "vitest"
import { repairAddress } from "./workOrderDispatch"

it("keeps the complete lease address on a repair", () => {
  const address = "14 Sample Drive, Durham, NC 27701"
  expect(repairAddress({address, state: "NC"})).toBe(address)
  expect(repairAddress({address: address + "-2345", city: "Durham", state: "NC"})).toBe(address + "-2345")
})
it("adds missing city and state once", () => {
  for (const address of ["14 Sample Drive", "14 Sample Drive, Durham"]) {
    expect(repairAddress({address, city:"Durham", state:"NC"})).toBe("14 Sample Drive, Durham, NC")
  }
})
