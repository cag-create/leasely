import {expect,it} from "vitest";
import {consistencyChecks} from "./applicationReview";
import {canCollect,canRelease} from "./moveInGate";
const paid={status:"paid",firstMonthPaid:1,depositPaid:1,securityDeposit:90000,tenantSignedAt:new Date(),landlordSignedAt:new Date(),paidAt:new Date()};
it("requires both signatures for checkout",()=>{
  const awaiting={...paid,status:"awaiting_payment",paidAt:null,firstMonthPaid:0};
  expect(canCollect(awaiting)).toBe(true);
  expect(canCollect({...awaiting,landlordSignedAt:null})).toBe(false);
  expect(canCollect({...awaiting,tenantSignedAt:null})).toBe(false);
  expect(canCollect(paid)).toBe(false);
});
it("requires full settlement and prevents a second release",()=>{
  expect(canRelease(paid)).toBe(true);
  for(const patch of [{landlordSignedAt:null},{tenantSignedAt:null},{paidAt:null},{firstMonthPaid:0},{depositPaid:0},{status:"active"},{status:"terminated"}]){
    expect(canRelease({...paid,...patch})).toBe(false);
  }
  expect(canRelease({...paid,securityDeposit:0,depositPaid:0})).toBe(true);
});
it("surfaces repeated phone fields without exposing raw numbers",()=>{
  const flags=consistencyChecks({applicantPhone:"+1 (919) 555-0112",employerPhone:"9195550112"});
  expect(flags).toContain("Same phone listed for applicant and employer.");
  expect(flags.join("")).not.toContain("919");
});
