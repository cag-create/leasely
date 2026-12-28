type Gate = {
  status:string,tenantSignedAt:Date|null,landlordSignedAt:Date|null,
  firstMonthPaid:number|null,depositPaid:number|null,securityDeposit:number|null,paidAt:Date|null
}
export function canCollect(l:Gate){
  return l.status==="awaiting_payment" && !!l.tenantSignedAt && !!l.landlordSignedAt;
}
export function canRelease(l:Gate){
  return l.status==="paid" && !!l.tenantSignedAt && !!l.landlordSignedAt && !!l.paidAt &&
    l.firstMonthPaid===1 && (!l.securityDeposit || l.depositPaid===1);
}
