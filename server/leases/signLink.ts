import {createHmac,timingSafeEqual} from "node:crypto";
import {TRPCError} from "@trpc/server";
import {portalSecret} from "../portalAccess";

type Recipient = {id:number,tenantEmail:string};
export function signingToken(lease:Recipient,until=Date.now()+30*86400000){
  const signature=createHmac("sha256",portalSecret()).update(JSON.stringify(["sign-document",lease.id,lease.tenantEmail,until])).digest("base64url");
  return until+"."+signature;
}
export function requireSigningLink(lease:Recipient,token?:string){
  const until=Number(token?.split(".")[0]);
  const supplied=Buffer.from(token??"");
  const expected=Buffer.from(signingToken(lease,until));
  if(!Number.isSafeInteger(until)||until<=Date.now()||expected.length!==supplied.length||!timingSafeEqual(expected,supplied)){
    throw new TRPCError({code:"FORBIDDEN",message:"Open the latest signing link in your email or ask your manager to resend it."});
  }
}
